const openingStorageKey = "fortalaka:opening-shown-at";

export const handoffScript = `
try {
  const savedAt = Number(sessionStorage.getItem(${JSON.stringify(openingStorageKey)}));
  if (savedAt) {
    sessionStorage.removeItem(${JSON.stringify(openingStorageKey)});
    const age = Date.now() - savedAt;
    if (age >= 0 && age < 60000) {
      document.documentElement.setAttribute("data-fk-opening-complete", "");
    }
  }
} catch {}
`;

export const launchScript = `
const markOpening = () => {
  try {
    sessionStorage.setItem(${JSON.stringify(openingStorageKey)}, String(Date.now()));
  } catch {}
};
document.querySelector(".fk-opening-action a").addEventListener("click", markOpening);

const crest = document.querySelector(".fk-opening-crest");
const animations = crest.getAnimations ? crest.getAnimations({ subtree: true }) : [];
Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
  markOpening();
  window.location.replace("/");
});
`;
