// index.html controller — Hero / Landing page

import { startDemoSession } from "./auth.js";

const demoBtn = document.getElementById("hero-demo-btn");
if (demoBtn) {
  demoBtn.addEventListener("click", startDemoSession);
}
