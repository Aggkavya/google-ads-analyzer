export function ActionApplyButton({ label = "Apply", onApply }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-primary";
  button.textContent = label;

  button.addEventListener("click", async () => {
    const confirmed = window.confirm("This may apply a change to Google Ads. Continue?");
    if (!confirmed) {
      return;
    }

    button.disabled = true;
    try {
      await onApply();
      window.alert("Action submitted.");
    } catch (error) {
      window.alert(error.message);
    } finally {
      button.disabled = false;
    }
  });

  return button;
}
