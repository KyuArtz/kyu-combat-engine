// Backward-compatible browser entry point. The modular UI lives in app.mjs.
import("/app.mjs").catch((error) => {
  console.error("Combat Lab UI failed to load", error);
});
