// immersive 0.2.0, as installed, draws no MAPPLS mark, so we show the attribution text ourselves (a key term).
export async function markDrawer() {
  return (ctx, width, height) => {
    ctx.font = '700 34px system-ui, sans-serif';
    const w = ctx.measureText('Maps by © MAPPLS').width;
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    ctx.fillRect(24, height - 82, w + 32, 56);
    ctx.fillStyle = '#222';
    ctx.textAlign = 'left';
    ctx.fillText('Maps by © MAPPLS', 40, height - 42);
  };
}
