import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'snowman',
  component: 'AbovePrompt',
  surface: 'desktop',
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 19 }, view: {},
  },
} as const

test('rolling two balls and stacking them makes a snowman', async $ => {
  const ui = await $.ui.mount(BAND)
  const IN = { in: 'snow-0' } as const
  await ui.resize({ columns: 100, rows: 5, ...IN })
  await ui.advance(200)
  const has = async (color: string) =>
    JSON.stringify(await ui.findAll({ type: 'Box', ...IN })).includes(color)
  const drag = async (path: readonly (readonly [number, number])[]) => {
    for (const [i, [x, y]] of path.entries()) {
      await ui.pointer({ type: i === 0 ? 'down' : 'move', x, y, button: 'left', ...IN })
      await ui.advance(70)
    }
    const [x, y] = path[path.length - 1]!
    await ui.pointer({ type: 'up', x, y, button: 'left', ...IN })
    await ui.advance(1500)
  }
  await drag([[5, 4], [15, 4], [30, 4], [45, 4]])
  expect(await has('#ee7d3b')).toBe(false)
  await drag([[95, 4], [85, 4], [70, 4], [60, 4], [55, 1], [45, 0]])
  expect(await has('#ee7d3b')).toBe(true)
  await ui.unmount()
})

test('the falling snow is a scene the engine accepts', async $ => {
  const ui = await $.ui.mount({
    plugin: 'snowman', component: 'Backdrop', surface: 'desktop', props: { scene: 'snowfall' },
  } as never)
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('/snow off takes the snow away and /snow brings it back', async ($, on) => {
  on('theme.set', () => ({ value: { isDrawn: true } }) as never)
  on('theme.clear', () => ({ value: { isDrawn: true } }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const run = (args: string) => $.command.run({ command: 'snow', args } as never)
  const isSnowing = async () => {
    const ui = await $.ui.mount(BAND)
    const found = await ui.find({ type: 'Client' })
    await ui.unmount()
    return found !== undefined
  }
  await run('off')
  expect(await isSnowing()).toBe(false)
  await run('')
  expect(await isSnowing()).toBe(true)
})

// The app refuses a drawing of more than 100,000 characters.
for (const columns of [100, 160, 240, 400]) {
  test(`a full field stays well under the drawing limit at ${columns} columns`, async $ => {
    const ui = await $.ui.mount(BAND)
    const IN = { in: 'snow-0' } as const
    await ui.resize({ columns, rows: 5, ...IN })
    let most = 0
    const measure = async () => {
      const all = await ui.findAll({ type: 'Box', ...IN })
      expect(all.length).toBeGreaterThan(5)
      const size = all.slice(1).reduce((n, b) => n + JSON.stringify({ type: b.type, props: b.props }).length + 1, 0)
      most = Math.max(most, size)
    }
    await ui.advance(200)
    await measure()
    for (let i = 0; i < 8; i += 1) {
      const from = Math.floor((columns * (i + 0.1)) / 8)
      const to = Math.floor((columns * (i + 0.9)) / 8)
      await ui.pointer({ type: 'down', x: from, y: 4, button: 'left', ...IN })
      for (let x = from; x <= to; x += 3) await ui.pointer({ type: 'move', x, y: 4, button: 'left', ...IN })
      if (i % 2 === 1) await ui.pointer({ type: 'move', x: Math.floor((columns * (i - 0.1)) / 8), y: 0, button: 'left', ...IN })
      await ui.pointer({ type: 'up', x: to, y: 4, button: 'left', ...IN })
      await ui.advance(700)
      await measure()
    }
    await ui.advance(20000)
    await measure()
    if (most > 85000) throw new Error(`drawing reached ${most} characters`)
    await ui.unmount()
  })
}
