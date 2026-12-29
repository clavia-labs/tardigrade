for (const box of document.querySelectorAll(".prompt")) {
  const code = box.querySelector("code");
  const copy = box.querySelector("button");
  let feedback;
  copy.onclick = async () => {
    const task = code.textContent.trim();
    try {
      await navigator.clipboard.writeText(task);
      copy.textContent = "copied";
    } catch {
      window.prompt("Copy prompt", task);
    }
    clearTimeout(feedback);
    feedback = setTimeout(() => (copy.textContent = "copy"), 1600);
  };
}

async function showStars() {
  try {
    const response = await fetch(
      "https://api.github.com/repos/clavia-labs/tardigrade",
    );
    if (!response.ok) return;
    const { stargazers_count: stars } = await response.json();
    if (!Number.isInteger(stars)) return;
    const count = document.getElementById("star-count");
    count.textContent = stars.toLocaleString("en-US");
    count.setAttribute("aria-label", count.textContent + " stars");
  } catch {
    // The repository link works even when GitHub is unavailable.
  }
}
showStars();
