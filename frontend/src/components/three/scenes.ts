import type { Group, Object3D } from 'three'
import { damp, groundShadow, pop, ramp, blob, solid } from './clay'
import { createMascot } from './mascot'
import { createBubble, createCalendar, createChatWindow, createCheck, createClock, createDocument, createMagnifier, createShield, createTray } from './props'
import type { SceneSetup } from './stage'

/** Small bob for things that hover. Starts at 0, so the first frame matches the still picture. */
const bob = (t: number, seconds: number, height: number) => Math.sin((t * Math.PI * 2) / seconds) * height

/**
 * Hero: the assistant beside its chat window with the clinic's things around it. It waves once,
 * the window plays one question and answer, then it only breathes and watches the pointer.
 */
const hero: SceneSetup = {
  frame: { width: 6.7, height: 5.5, y: 0.05 },
  build(scene, clay) {
    const mascot = createMascot(clay)
    mascot.root.position.set(1.05, -0.25, 0.3)
    mascot.armL.rotation.z = -1.95
    const shadow = groundShadow(3.2, 1.3)
    shadow.position.set(1.05, -2.45, 0.2)

    const chat = createChatWindow(clay)
    chat.root.position.set(-1.72, 0.05, -0.6)
    chat.root.rotation.set(0, 0.3, 0.02)

    const document = createDocument(clay, 'peach')
    document.position.set(-0.55, 2.0, -0.7)
    document.scale.setScalar(0.85)
    document.rotation.set(0.05, 0.2, 0.16)
    const check = createCheck(clay, 0.95)
    check.position.set(0.36, -0.36, 0.14)
    document.add(check)

    const calendar = createCalendar(clay)
    calendar.position.set(2.65, 1.95, -0.7)
    calendar.rotation.set(0.05, -0.35, -0.14)
    const clock = createClock(clay)
    clock.root.position.set(-1.0, -1.85, 0.45)
    clock.root.rotation.set(0, 0.25, 0)
    const shield = createShield(clay)
    shield.position.set(2.85, 0.35, -0.2)
    shield.rotation.set(0, -0.4, -0.08)
    shield.scale.setScalar(0.88)

    const beads = ([[-1.9, 1.95, 'mintDeep', 0.26], [1.0, 2.45, 'peach', 0.12], [-2.5, -1.75, 'sand', 0.24], [2.75, -1.1, 'skyDeep', 0.16]] as const).map(([x, y, color, size]) =>
      solid(blob(size, size, size, 2, 24), clay(color), x, y, 0),
    )
    scene.add(mascot.root, shadow, chat.root, document, calendar, clock.root, shield, ...beads)

    // Each floats at its own pace, so the group never moves as one block; depth is the pointer parallax
    const floating = ([[chat.root, 7, 0.05, 0.05], [document, 5.5, 0.09, 0.13], [calendar, 6.5, 0.08, 0.13], [clock.root, 5, 0.06, 0.17], [shield, 6, 0.09, 0.12], ...beads.map((bead, i) => [bead, 4.5 + i, 0.12, 0.2] as const)] as const).map(
      ([object, seconds, height, depth]) => ({ object: object as Object3D, seconds, height, depth, x: object.position.x, y: object.position.y }),
    )
    const drift = { x: 0, y: 0 }
    let conversation = 0
    let started = false

    return {
      poke() {
        mascot.wave()
        // Only restart a conversation that has finished
        if (conversation > 4) conversation = 0
      },
      update(t, dt, { pointer }, still) {
        clock.setTime(new Date())
        if (!still && t > 0.25 && !started) {
          started = true
          mascot.wave()
        }
        mascot.look = still ? { x: -0.15, y: 0 } : { x: pointer.x, y: pointer.y }
        if (still) mascot.armL.rotation.z = -1.95
        else if (t > 0) mascot.update(t, dt)
        mascot.root.position.y = -0.25 + bob(t, 5, 0.07)
        shadow.material.opacity = 0.3 - bob(t, 5, 0.05)

        drift.x = damp(drift.x, pointer.x, 3, dt)
        drift.y = damp(drift.y, pointer.y, 3, dt)
        for (const item of floating) {
          item.object.position.x = item.x - drift.x * item.depth
          item.object.position.y = item.y + drift.y * item.depth + bob(t, item.seconds, item.height)
        }

        conversation += dt
        const c = still || t === 0 ? 99 : conversation
        chat.question.scale.setScalar(Math.max(pop(c, 0.5, 0.95), 0.001))
        chat.answer.scale.setScalar(Math.max(pop(c, 2.3, 2.8), 0.001))
        const typing = c > 1.15 && c < 2.3
        chat.typing.visible = typing
        if (typing) chat.dots.forEach((dot, i) => (dot.position.y = Math.max(Math.sin(c * 9 - i * 0.9), 0) * 0.08))
      },
    }
  },
}

/**
 * How it works, driven by scroll: documents drop into the tray (step 1), the assistant takes one
 * up and reads it (step 2), the answer comes out with that document pinned to it (step 3).
 */
const journey: SceneSetup = {
  frame: { width: 6.1, height: 5.2, x: -0.28, y: 0.08 },
  lift: 1.1,
  build(scene, clay) {
    const mascot = createMascot(clay)
    mascot.root.position.set(0.85, 0.15, -0.5)
    const mascotShadow = groundShadow(3, 1.3)
    mascotShadow.position.set(0.85, -2.15, -0.5)
    const tray = createTray(clay)
    tray.position.set(-1.6, -1.8, 0.5)
    tray.rotation.y = 0.35
    const trayShadow = groundShadow(2.6, 1.9)
    trayShadow.position.set(-1.6, -1.92, 0.5)

    const papers = (['skyDeep', 'peach', 'mintDeep'] as const).map((color) => createDocument(clay, color))
    const answer = createBubble(clay, 2.2, 1.0, 'butter', 'right', [1.6, 1.75, 1.1], 'sand')
    const check = createCheck(clay, 1.25)
    check.position.set(-0.98, 0.46, 0.16)
    answer.add(check)
    scene.add(mascot.root, mascotShadow, tray, trayShadow, answer, ...papers)

    let p = 0

    function pose(paper: Group, index: number) {
      const drop = ramp(p, 0.02 + index * 0.07, 0.2 + index * 0.07)
      // Hovering in the air above, then standing in the tray one behind the other
      const x = -2.35 + index * 0.75 + (-1.72 + index * 0.13 - (-2.35 + index * 0.75)) * drop
      const y = 1.35 + (index % 2) * 0.5 + (-1.28 - (1.35 + (index % 2) * 0.5)) * drop
      const z = 0.4 + (0.72 - index * 0.26 - 0.4) * drop
      paper.position.set(x, y, z)
      paper.rotation.set(-0.12 * drop, 0.35 * drop + (1 - drop) * (0.4 - index * 0.25), (1 - drop) * (0.2 - index * 0.2))
      paper.scale.setScalar(1)
    }

    return {
      poke: () => mascot.wave(),
      update(t, dt, input, still) {
        p = still ? input.progress : damp(p, input.progress, 6, dt)
        papers.forEach(pose)

        // The first paper is lifted out, held up to read, then clipped onto the answer
        const lift = ramp(p, 0.36, 0.52)
        const clip = ramp(p, 0.68, 0.82)
        const paper = papers[0]
        const mix = (value: number, held: number, pinned: number) => value + (held - value) * lift + (pinned - held) * clip
        paper.position.set(mix(paper.position.x, -0.62, -0.95), mix(paper.position.y, -0.35, 0.72) + Math.sin(lift * Math.PI) * 0.35, mix(paper.position.z, 1.15, 1.0))
        paper.rotation.set(mix(paper.rotation.x, 0.05, 0), mix(paper.rotation.y, 0.55, 0.12), mix(paper.rotation.z, 0.06, -0.12))
        paper.scale.setScalar(mix(1, 1.15, 0.62))

        const out = pop(p, 0.7, 0.86)
        answer.visible = p > 0.7
        answer.scale.setScalar(Math.max(out, 0.001))
        answer.position.set(-1.52, 1.5 + bob(t, 5, 0.05), 0.75)
        answer.rotation.set(0, 0.16, 0)
        paper.position.y += bob(t, 5, 0.05) * clip

        // It looks at whatever the step is about; the pointer only nudges it
        const reading = ramp(p, 0.36, 0.48) * (1 - ramp(p, 0.68, 0.8))
        const step = p < 0.36 ? { x: -0.75, y: 0.35 } : p < 0.7 ? { x: -0.65, y: 0.75 } : { x: 0, y: 0 }
        mascot.look = { x: step.x + input.pointer.x * 0.25, y: step.y + input.pointer.y * 0.2 }
        mascot.tilt = reading * 0.08
        mascot.update(t, dt)
        // The near hand reaches for the paper while it reads
        const reach = still ? reading : reading * 0.9
        mascot.armL.rotation.x = -reach * 0.7
        mascot.armL.rotation.z += (-1.05 - mascot.armL.rotation.z) * reach
        mascot.root.position.y = 0.15 + bob(t, 5, 0.06)
        mascotShadow.material.opacity = 0.28 - bob(t, 5, 0.04)
      },
    }
  },
}

/** The assistant looking over the bottom edge, for the closing call to action. */
const peek: SceneSetup = {
  frame: { width: 3.9, height: 2.35, y: 0.02 },
  lift: 0.15,
  build(scene, clay) {
    const mascot = createMascot(clay)
    mascot.root.position.set(0, -1.35, 0)
    // Both mitts over the edge
    const hands = [-1, 1].map((side) => {
      const hand = solid(blob(0.44, 0.4, 0.36, 2.2, 32), clay('mint'), side * 1.24, -0.86, 0.85)
      hand.rotation.z = side * 0.12
      return hand
    })
    mascot.armL.visible = mascot.armR.visible = false
    scene.add(mascot.root, ...hands)
    let hop = 9
    return {
      poke() {
        hop = 0
      },
      update(t, dt, { pointer }, still) {
        hop += dt
        const up = still ? 1 : ramp(t, 0.1, 0.9)
        mascot.look = { x: pointer.x * 1.15, y: pointer.y }
        mascot.update(t, still ? 0 : dt)
        mascot.root.position.y = -1.35 - (1 - up) * 1.5 + bob(t, 4.5, 0.035) + (hop < 0.6 ? Math.sin((hop / 0.6) * Math.PI) * 0.16 : 0)
      },
    }
  },
}

/** The assistant alone, waving hello: sign-in and the empty patient chat. */
const greet: SceneSetup = {
  frame: { width: 3.6, height: 4.8, y: -0.03 },
  build(scene, clay) {
    const mascot = createMascot(clay)
    mascot.root.position.y = -0.3
    const shadow = groundShadow(3, 1.2)
    shadow.position.set(0, -2.15, 0)
    scene.add(mascot.root, shadow)
    let started = false
    return {
      poke: () => mascot.wave(),
      update(t, dt, { pointer }, still) {
        if (!still && t > 0.3 && !started) {
          started = true
          mascot.wave()
        }
        mascot.look = still ? { x: 0, y: 0 } : { x: pointer.x, y: pointer.y }
        mascot.update(t, still ? 0 : dt)
        mascot.root.position.y = -0.3 + bob(t, 5, 0.07)
        shadow.material.opacity = 0.28 - bob(t, 5, 0.05)
      },
    }
  },
}

/** Page not found: it searches with a magnifying glass, one side and then the other. */
const lost: SceneSetup = {
  frame: { width: 4.9, height: 4.8, x: 0.4, y: -0.03 },
  build(scene, clay) {
    const mascot = createMascot(clay, { mood: 'lost' })
    mascot.root.position.y = -0.3
    const magnifier = createMagnifier(clay)
    // In the hand: the handle points back along the arm
    magnifier.position.set(0, -1.65, 0.12)
    magnifier.rotation.z = Math.PI
    mascot.armR.add(magnifier)
    const shadow = groundShadow(3, 1.2)
    shadow.position.set(0, -2.2, 0)
    scene.add(mascot.root, shadow)
    return {
      poke: () => mascot.wave(),
      update(t, dt, { pointer }, still) {
        const search = still ? 0.7 : Math.sin(t * 0.8)
        mascot.look = { x: search * 0.75 + pointer.x * 0.4, y: 0.15 + pointer.y * 0.4 }
        mascot.tilt = -search * 0.12
        mascot.update(t, dt)
        mascot.armR.rotation.z = 2.15 + search * 0.14
        mascot.root.rotation.y = search * 0.12
        mascot.root.position.y = -0.3 + bob(t, 5, 0.07)
        shadow.material.opacity = 0.28 - bob(t, 5, 0.05)
      },
    }
  },
}

export const SCENES = { hero, journey, peek, greet, lost }
export type SceneName = keyof typeof SCENES
