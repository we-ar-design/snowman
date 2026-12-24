import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { SCENE } from './scene'

const isOn = atom({ plugin: 'snowman', key: 'isOn' } as const, true)
const round = atom({ plugin: 'snowman', key: 'round' } as const, 0)
const aspect = atom({ plugin: 'snowman', key: 'aspect' } as const, 2.4)

const LOOK = { backdrop: { scene: 'snowfall', glass: false } } as const

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'snow',
      description: '눈 켜기/끄기 (on, off), 새로 쌓기 (reset), 눈덩이 모양 (wide, narrow)',
    })
    if (await read($, isOn)) await $.theme.set(LOOK)

    return next(e)
  })

  on('command.run', { command: 'snow' }, async ($, e) => {
    const word = e.args.trim()

    if (word === 'off') {
      await update($, isOn, () => false)
      await $.theme.clear()
      return { text: '눈을 껐어요. /snow on 으로 다시 켤 수 있어요.' }
    }
    if (word === 'reset') {
      await update($, round, n => n + 1)
      return { text: '눈을 새로 쌓았어요.' }
    }
    if (word === 'wide' || word === 'narrow') {
      const by = word === 'wide' ? 0.15 : -0.15
      await update($, aspect, n => Math.min(4, Math.max(1.2, n + by)))
      return { text: word === 'wide' ? '눈덩이를 조금 넓혔어요.' : '눈덩이를 조금 좁혔어요.' }
    }
    await update($, isOn, () => true)
    await $.theme.set(LOOK)
    return { text: '눈이 내려요. 입력창 위에 쌓인 눈을 누른 채 옆으로 굴려 보세요.' }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.scene !== 'snowfall') return next(e)
    const { Svg } = $.ui.resolve(e)

    return <Svg source={SCENE} alt="천천히 내리는 눈" isInteractive />
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.hasSurvey || !(await read($, isOn))) return next(e)
    const { Box, Client } = $.ui.resolve(e)
    const rows = Math.min(5, e.props.maxRows)
    const key = `snow-${await read($, round)}`

    return (
      <Box mono width="100%" height={rows}>
        <Client key={key} module="./snow.tsx" width="100%" height={rows} props={{ aspect: await read($, aspect) }} />
      </Box>
    )
  })
}
