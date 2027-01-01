const manageLink = document.querySelector('a[href="/foods"]');
const targets = document.querySelectorAll('input[type="number"]');

manageLink.addEventListener("click", (event) => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const changed = Array.from(targets).some((input) => input.value !== input.defaultValue);
  if (changed && !window.confirm("未保存の基準量を破棄して、食材の追加・削除に移動しますか？")) {
    event.preventDefault();
  }
});
