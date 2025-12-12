let alertContainer: HTMLDivElement | null = null;

const getAlertContainer = () => {
  if (alertContainer) return alertContainer;
  if (typeof document === "undefined") return null;

  const container = document.createElement("div");
  container.className = "alert-container";
  document.body.appendChild(container);
  alertContainer = container;
  return container;
};

export const showAlert = (message: string, duration = 3200) => {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const container = getAlertContainer();
  if (!container) return;

  const alertEl = document.createElement("div");
  alertEl.className = "alert-message";
  alertEl.textContent = message;
  container.appendChild(alertEl);

  // Trigger entrance transition
  requestAnimationFrame(() => {
    alertEl.classList.add("show");
  });

  const removeAlert = () => {
    alertEl.classList.remove("show");
    alertEl.classList.add("hide");
    window.setTimeout(() => alertEl.remove(), 200);
  };

  const timeoutId = window.setTimeout(removeAlert, duration);

  alertEl.addEventListener("click", () => {
    window.clearTimeout(timeoutId);
    removeAlert();
  });
};
