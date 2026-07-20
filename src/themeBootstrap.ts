const savedTheme = localStorage.getItem("aria-theme");
document.documentElement.dataset.theme =
  savedTheme === "light" ? "light" : "dark";
export {};
