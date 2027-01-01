const editor = document.querySelector("form");
function changed() {
  return Array.from(editor.querySelectorAll("input,select")).some((field) => {
    if (field.tagName === "SELECT") {
      const initial = field.querySelector("option[selected]") ?? field.options[0];
      return field.value !== initial.value;
    }
    return field.value !== field.defaultValue;
  });
}

function confirmDiscard(event) {
  if (changed() && !window.confirm("未保存の変更を破棄してもよろしいですか？")) {
    event.preventDefault();
  }
}

document.addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (event.target.closest("a:not([data-cancel])")) confirmDiscard(event);
});
document.addEventListener("submit", (event) => {
  if (event.target !== editor) confirmDiscard(event);
});
