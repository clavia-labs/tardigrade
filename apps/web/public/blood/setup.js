const prompt = document.getElementById("agent-prompt");
const copy = document.getElementById("copy");
let feedback;
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(prompt.innerText.trim());
    copy.textContent = "copied";
  } catch {
    window.getSelection().selectAllChildren(prompt);
    copy.textContent = "selected";
  }
  clearTimeout(feedback);
  feedback = setTimeout(() => (copy.textContent = "copy"), 1600);
};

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

const idea = document.getElementById("actor-idea");
const copyIdea = document.getElementById("copy-idea");
let resetIdea;
copyIdea.onclick = async () => {
  const actor = idea.value.trim() || idea.placeholder;
  const task = prompt.innerText.trim() + "\n\nBuild a durable actor in Blood for this idea: " + actor +
    ". Define its events, state, reducers, derived values and effects. Show how to run it and test recovery from the event log.";
  try {
    await navigator.clipboard.writeText(task);
    copyIdea.textContent = "Copied";
  } catch {
    window.prompt("Copy your actor prompt", task);
  }
  clearTimeout(resetIdea);
  resetIdea = setTimeout(() => (copyIdea.textContent = "Copy prompt"), 1600);
};
