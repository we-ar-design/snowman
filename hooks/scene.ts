// Snow over the whole window: three layers, each drawn twice, one screen
// apart, so that sliding a layer down by one screen loops with no seam.
const layer = (count: number, size: number, opacity: number, seconds: number, seed: number) => {
  let dots = ''
  for (let i = 0; i < count; i += 1) {
    const x = (seed + i * 377) % 1600
    const y = (seed * 3 + i * 613) % 1000
    const r = size + (i % 3) * 0.4
    dots += `<circle cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y - 1000}" r="${r}"/>`
  }
  return `<g opacity="${opacity}" style="animation:fall ${seconds}s linear infinite">${dots}</g>`
}

export const SCENE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">' +
  '<style>.s{fill:#8fa9c8}@media (prefers-color-scheme: dark){.s{fill:#ffffff}}' +
  '@keyframes fall{from{transform:translateY(0px)}to{transform:translateY(1000px)}}</style><g class="s">' +
  layer(26, 1.2, 0.35, 60, 41) +
  layer(18, 1.9, 0.5, 42, 173) +
  layer(9, 2.8, 0.6, 30, 907) +
  '</g></svg>'
