// Starter entry point: draws the project name on the canvas. Replace with the real app/game.
(function () {
  const canvas = document.getElementById('stage');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#060913';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#4de1ff';
  ctx.font = '28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(document.title, canvas.width / 2, canvas.height / 2);
})();
