import { mkdir, readFile } from "node:fs/promises";
import writeFileAtomic from "write-file-atomic";
import * as cheerio from "cheerio";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const diningHallNames = ["top-of-lenoir", "chase"];
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, "..");
const nutritionFactsPath = join(projectRoot, "data", "nutritionFacts.json");
const menusPath = join(projectRoot, "data", "diningHallMenus.json");

function nextWeekISO(): string[] {
  const out = [];
  const today = new Date();

  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    out.push(d.toISOString().slice(0, 10));
  }

  return out;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  // Make directory
  await mkdir(join(projectRoot, "data"), { recursive: true });
  // Load existing data -- we only want to scrape what we strictly need.
  let distinctItems: Record<number, string> = {};
  let nutritionFacts: NutritionFacts;
  try {
    nutritionFacts = new Map(
      Object.entries(JSON.parse(await readFile(nutritionFactsPath, "utf8"))),
    );
  } catch {
    nutritionFacts = new Map();
  }
  let diningHalls: DiningHalls;
  try {
    diningHalls = JSON.parse(await readFile(menusPath, "utf8"));
  } catch {
    diningHalls = {};
  }

  // Iterate over dining halls
  for (const hall of diningHallNames) {
    console.log(hall);
    const diningHallDates = diningHalls[hall] ?? ({} as DiningHallDates);
    diningHalls[hall] = diningHallDates;

    // Iterate over dates in the next week that we do not yet have data for
    const existingDates = new Set(Object.keys(diningHallDates));
    const datesToFetch = nextWeekISO().filter(
      (item) => !existingDates.has(item),
    );
    for (const date of datesToFetch) {
      console.log(date);
      const diningHallTimeSlots = {} as DiningHallTimeSlots;
      diningHallDates[date] = diningHallTimeSlots;

      // @TODO: Think about this request, dumb it down a bit. Currently copied straight from Chrome, we don't need all these headers (I hope)
      const menuPage = await (
        await fetch(`https://dining.unc.edu/locations/${hall}/?date=${date}`, {
          cache: "default",
          credentials: "include",
          headers: {
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            Priority: "u=0, i",
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
          },
          // method: "GET",
          mode: "cors",
          // redirect: "follow",
          // referrer: "https://dining.unc.edu/menu-hours/?date=2025-11-13",
          // referrerPolicy: "strict-origin-when-cross-origin",
        })
      ).text();

      // Load the page as a cheerio object
      const $ = cheerio.load(menuPage);

      // Get the names for our timeslots (Breakfast, Lunch, Dinner, etc.)
      const menuTimes = $("div.c-tabs-nav")
        .find("button div.c-tabs-nav__link-inner")
        .map((_, el) => $(el).text().trim())
        .get() as [string];
      // If we want to strip out the time data. I think we'll probably want to provide context to the AI.
      // .map((el) => el.split("(")[0]?.trim());

      // Iterate over each menu timeslot
      for (const [menuTimeIdx, menuTimeName] of menuTimes.entries()) {
        const diningHallStations = {} as DiningHallStations;
        diningHallTimeSlots[menuTimeName] = diningHallStations;
        const menuTimeTab = $(`#tabinfo-${menuTimeIdx + 1}`);

        // Each station
        const menuStationLabels = menuTimeTab
          .find(".c-tab__content > .menu-station > button")
          .map((_, el) => $(el).text().trim())
          .get();

        // Each station's items
        const menuStationElements = menuTimeTab
          .find(".c-tab__content > .menu-station > div")
          .toArray();

        for (const [
          menuStationIdx,
          menuStation,
        ] of menuStationElements.entries()) {
          const menuStationWrapped = $(menuStation);

          const itemToRecipeMap = menuStationWrapped
            .find("ul > li > a")
            .toArray()
            .map((el) => {
              const wrapped = $(el);
              const recipieId = Number(wrapped.attr("data-recipe"));
              const name = wrapped.text().trim();
              return {
                name: name,
                recipieId: recipieId,
              };
            }) as [MenuItem];
          diningHallStations[menuStationLabels[menuStationIdx]] =
            itemToRecipeMap;
          const objectForm = Object.fromEntries(
            itemToRecipeMap.map((item) => [item.recipieId, item.name]),
          );
          distinctItems = { ...distinctItems, ...objectForm };
        }
      }
    }
  }

  const nutritionFactsToScrape = Object.fromEntries(
    Object.entries(distinctItems).filter(
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      ([recipieId, _]) => !nutritionFacts.has(recipieId),
    ),
  );
  console.log(
    `Loading nutrition facts for ${Object.keys(nutritionFactsToScrape).length} items.`,
  );

  for (const [recipieId, name] of Object.entries(nutritionFactsToScrape)) {
    let nutritionPage;
    let nutritionPageRaw;
    try {
      nutritionPageRaw = await (
        await fetch(
          `https://dining.unc.edu/wp-content/themes/nmc_dining/ajax-content/recipe.php?recipe=${recipieId}&hide_allergens=0`,
          {
            cache: "default",
            credentials: "include",
            headers: {
              Accept: "*/*",
              "Accept-Language": "en-US,en;q=0.9",
              Priority: "u=3, i",
              "User-Agent":
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
              "X-Requested-With": "XMLHttpRequest",
            },
            method: "GET",
            // mode: "cors",
            redirect: "follow",
            // referrer:
            //   "https://dining.unc.edu/locations/top-of-lenoir/?date=2025-11-25",
            // referrerPolicy: "strict-origin-when-cross-origin",
          },
        )
      ).text();
      nutritionPage = JSON.parse(nutritionPageRaw).html;
    } catch (error) {
      if (error instanceof Error) {
        console.warn(nutritionPageRaw);
        console.error(error.message);
      } else {
      }
      continue;
    }

    const $ = cheerio.load(nutritionPage);
    const nutritionData: Record<string, string> = Object.fromEntries(
      $("table.nutrition-facts-table th")
        .toArray()
        .map((el) => {
          const wrapped = $(el);
          return (
            wrapped
              .text()
              // Splits on the first space then number (or fraction), gives us [description, amount]
              // This regex sucked to write
              .split(/ (?=[0-9\u00BC-\u00BE\u2150-\u215E])/, 2)
              .map((el) => el.trim())
          );
        }),
    );
    const ingredients: string[] = $("table + p")
      .first()
      .text()
      .substring(14)
      .split(/,(?: |\n)/);

    const allergens: string[] = $('h6:contains("Allergens") + p')
      .first()
      .text()
      .split(", ")
      .filter((ele: string) => ele.length > 0);

    nutritionFacts.set(recipieId, {
      name,
      nutritionData,
      ingredients,
      allergens,
    });
    // console.log(nutritionFacts);
    await sleep(300);
  }

  await writeFileAtomic(menusPath, JSON.stringify(diningHalls));
  await writeFileAtomic(
    nutritionFactsPath,
    JSON.stringify(Object.fromEntries(nutritionFacts)),
  );
}
main();

type DiningHalls = Record<string, DiningHallDates>;

type DiningHallDates = Record<string, DiningHallTimeSlots>;

type DiningHallStations = Record<string, [MenuItem]>;

type DiningHallTimeSlots = Record<string, DiningHallStations>;

type MenuItem = {
  name: string;
  recipieId: number;
};

type NutritionFacts = Map<
  string,
  {
    name: string;
    nutritionData: Record<string, string>;
    ingredients: string[];
    allergens: string[];
  }
>;
