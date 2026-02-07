const input = document.getElementById("items");
const btn = document.getElementById("howBtn");

btn.addEventListener("click", () => {
  alert(
    "Type what you have (comma-separated), then we can check inventory or suggest recipes.\n\nExample: eggs, bread, milk"
  );
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const value = input.value.trim();
    if (!value) return;
    alert(`You entered:\n${value}`);
  }
});