# UI Evidence Map — `<Phase / feature>`

> 每个阶段涉及 UI 时复制此模板。对标 Vuely 的布局、密度、交互顺序、状态和动效；证据不清时先回看视频。不得把推断写成已观察事实。

| SignFlow route/state | User outcome | Vuely evidence | Label | Parity target | SignFlow difference | Visual/interaction test | Product acceptance |
|---|---|---|---|---|---|---|---|
| `<route>` | `<outcome>` | `<video # + timestamp / keyframe / route>` | `OBSERVED` | `<layout/density/motion/state>` | `<OUR DESIGN or none>` | `<test + screenshot>` | `PENDING/ACCEPTED` |

## Required gate

- [ ] UI routes/states in this phase mapped: `100%`.
- [ ] Every parity claim has video/keyframe/route evidence; unlabeled inference count: `0`.
- [ ] Desktop/tablet/mobile target viewports pass visual regression and horizontal overflow is `0`.
- [ ] Console/page errors: `0`; keyboard, focus, Reduced Motion and WCAG 2.2 AA critical paths pass.
- [ ] Motion timings and state transitions are compared with the relevant Vuely evidence.
- [ ] Product Owner accepts every intentional SignFlow deviation.
