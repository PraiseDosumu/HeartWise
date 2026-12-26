// Part 1: View switching for Desktop & Mobile navigation

const VIEWS = ["today", "history", "report", "ask"];

function showView(activeView) {
  VIEWS.forEach((name) => {
    const section = document.getElementById("view-" + name);
    const desktopBtn = document.getElementById("nav-" + name);
    const mobileBtn = document.getElementById("mnav-" + name);

    const isActive = name === activeView;

    if (section) {
      section.classList.toggle("hidden", !isActive);
    }
    if (desktopBtn) {
      desktopBtn.classList.toggle("active", isActive);
    }
    if (mobileBtn) {
      mobileBtn.classList.toggle("active", isActive);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  VIEWS.forEach((name) => {
    const desktopBtn = document.getElementById("nav-" + name);
    const mobileBtn = document.getElementById("mnav-" + name);

    if (desktopBtn) {
      desktopBtn.addEventListener("click", () => showView(name));
    }
    if (mobileBtn) {
      mobileBtn.addEventListener("click", () => showView(name));
    }
  });

  showView("today");
});
