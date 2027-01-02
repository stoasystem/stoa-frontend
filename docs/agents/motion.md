# 动效：`src/motion`

浮层从哪里来，就收回哪里去；途中随时能接住、能反向。这些能力在 `src/motion/`，组件用 `useMotionSurface`；一直开着、从一处走到另一处的浮层用 `useTravellingSurface`。只从 `@/motion` 导入，不要引里面的文件，也不要在组件里另写弹簧、毫秒数或进退场关键帧。

## 选哪个角色

| 角色 | 用在 | 行为 |
| --- | --- | --- |
| `sheet` | 手机底部弹层 | 从下方的来源元素向上长开，能往下拖着关，背后页面略退、压暗 25% |
| `surface` | 从触发元素长出的浮层（对话框、盖在页面上的面板） | 四边一起展开，压暗 35%，不能拖 |
| `menu` | 高频的小浮层（下拉菜单、星图搜索） | 同 `surface`，快一倍，不压暗页面；用键盘打开、选择或关闭时立即出现、消失 |

参数全在 `src/motion/roles.ts`，要调手感只改那里。弹簧没有固定时长；`--motion-*`（`brand-tokens.css`）仍管普通的 CSS 过渡，减弱动效的时长也取自那里的 `--motion-reduced`。

## 接入

**对话框不用接。** `src/components/ui/dialog.tsx` 已经接好：用 `Dialog` / `DialogTrigger` / `DialogContent`，就从触发按钮（没有 `DialogTrigger` 时是打开那一刻有焦点的元素）长出、收回，使用处照旧只管 `open`。它退场时继续显示最后一次打开的内容，父组件可以立刻清空状态；退场没走完又打开，算一个新的对话框，里面的表单从头来。

**菜单也不用接。** 用 `src/components/ui/dropdown-menu.tsx` 的 `DropdownMenu` / `DropdownMenuTrigger`，加 `DropdownMenuContent`（带样式）或 `DropdownMenuPanel`（不带样式，自己给类名）；里面的菜单项可以直接用 Radix 的。不要再直接用 Radix 的 `Root` / `Content`。二级菜单不加动效。

自己做的浮层：

```tsx
const motion = useMotionSurface({ role: 'surface', open, surface, origin, backdrop, onClose: () => setOpen(false) })

{motion.present && (
  <>
    <div ref={backdrop} onClick={motion.requestClose} />
    <section ref={surface} {...motion.surfaceProps}>…</section>
  </>
)}
```

- **关闭有两种。** 自己能决定何时关：调 `requestClose()`，走完动画才调一次 `onClose`，途中浮层仍是开着的。开关由父组件的 `open` 控制：加 `linger`，`open` 变 `false` 后浮层靠 `present` 多留一会儿自己走完。不加 `linger` 时，父组件关闭立即生效。只由父组件关的浮层，`onClose` 不会被调用，给空函数即可。
- **关闭要立刻生效、又要看得到退场**：`linger: 'copy'`。`open` 一变 `false`，浮层就照常卸载，焦点归还、跳转、选中的动作都不等动画；退场的是一份不能点、读屏看不到的副本（`data-motion-copy`），再打开时从它的进度接着走。渲染条件就是 `open`，浮层上用返回的 `surfaceRef`（不传 `surface`）；有遮罩时，遮罩和浮层放在同一个一起卸载的父元素里。副本里没有 `<canvas>` 画的内容。非模态的面板、菜单、Radix 自己管理挂载的浮层用这种。
- **`linger` 只留住浮层，不留住内容。** 父组件关闭时常把内容一起清空，退场就成了空面板：要自己存着最后一次打开时的内容（例：`dialog.tsx` 的 `lastOpen`）。
- **退场中浮层仍在页面上**，但 `surfaceProps` 让它不收点击、回车和提交。模态浮层还占着焦点、对读屏隐藏着页面，这两样要自己先放开（例：`dialog.tsx` 的 `useLetGoOfThePage`）。
- **遮罩**（`backdrop`）由组件自己画到最终深浅（`MOTION_ROLES[role].dim`），动效层只改它的透明度；不要加 `backdrop-blur`，逐帧重算会卡。
- **来源**（`origin`）给 ref 或函数，每次开、关时现查，所以关闭时可以返回 `null`；可以没有；找不到、滚出屏幕或够不着时自动改为淡入加 24px 位移。打开后会卸载的来源，要留一个同样位置的占位（例：`ComposerPlace`），并在 `motion.closing` 时把真的放回去。
- **内容跟着哪里走**：默认浮层停在原位、从离来源最近的地方揭开。有标题、从上往下读的 `surface` 加 `lead: 'corner'`：内容随左上角一起移动，标题从头就在，右边和下边逐渐揭开。
- **放在 portal 里**也行，浮层元素可以晚一次渲染才出现；途中换成另一个元素（换了 `key`）时，新的从同样的进度接着走。
- **没有来源的底部弹层**（来源是画布上的一颗星）：`origin: 'bottom'`，从自己的下边沿长高，下边不动。浮层要固定在底部、`overflow: hidden`，高度由类名给（`h-full`），不要写行内 `height`。
- **占了别的东西的位置**（星卡接替右上角那一叠）：`origin: 'top'`，从自己的上沿往下展开；让位的那一叠见「边上的文字换了」。
- **由别的库摆位置**（Radix 菜单的 popper）：`placedLate`，等它摆好、第一次绘制之前再测量。
- **拖动**：把 `motion.dragHandle` 展开到把手上，仅 `sheet` 有效。`detent` 让它先停在较低的一档，父组件再按那一档排版。`levels` 是能上下来回拖的两档：`low` / `high` 两个高度、现在在哪一档 `at`、松手后停哪档 `onSettle`；`at` 改变时高度自己过渡，从低档再往下拖就关闭。有 `levels` 的把手上可以有按钮，轻点仍是点击，拖完那一下不算点击。例：`src/features/starmap/components/StarSheet.tsx`，外层元素给出停稳后的高度，里层元素才是会动的那个。
- **浮层里有和来源一样的东西**（Ask 的输入框）：`anchor` 给它的选择器，两者全程对齐；其中逐个对应的小件标 `data-motion-twin`。
- **`sheet` 的内容**用 `data-motion-part` 标明怎么跟着走：`edge` 标题栏随上沿走；`end` 贴着底部、被逐渐揭开；`start` 从顶部排起；`anchor` 与来源对齐的那一块。
- **背后页面很重时**（星图），给 `behind` 那个元素常驻 `backfaceVisibility: 'hidden'`：否则开关时它临时升成独立图层，整页重绘一次，会卡约 100ms。
- 打开时就该在那儿的浮层（链接直接进入、页面一来就开着），传 `entrance: false`：直接出现，只有退场归动效层。浮层自己不要再有 CSS 进场动画；一定要保留时也传它，动效层不碰那段动画。运动中浮层带 `clip-path`，静止后全部清除。

例子：`src/components/ui/dialog.tsx`（受控、portal、无 `anchor`）、`src/features/ask/AskHost.tsx`、`src/features/chapter/StageAsk.tsx`；副本退场的面板 `src/components/notifications/NotificationCenter.tsx`；紧贴来源、从它背后升起的列表，且要给别的东西让位时撤掉副本（`linger` 改回 `false`）`src/features/ask/AskRecent.tsx`；最小的受控浮层在 `tests/component/motionSurface.test.tsx`；跟着走的浮层在 `tests/component/motionTravel.test.tsx`；手感在 `/src/dev/components.html` 的 Motion 一节。

## 同一个浮层，换个地方摆

一直是同一个元素，一会儿盖在页面上，一会儿占满窗口，一会儿站到页面旁边：给 `useMotionSurface` 加 `place`，写它现在摆在哪种位置。`place` 一变，父组件照常当场排到新位置，画面从原来看得见的地方走过去；途中再按、改去第三处、按 Esc 关掉，都从当时的位置和速度接着走。

```tsx
const motion = useMotionSurface({ role: 'surface', open, surface, origin, place: full ? 'full' : beside ? 'beside' : 'over', onClose })

<MotionRoom id={beside ? 'beside' : 'whole'} back={!open} ref={page} parts={['[data-star-card]']}>…页面…</MotionRoom>
{motion.beforePlace}
{open && <section ref={surface} {...motion.surfaceProps}><div data-motion-inner>…</div></section>}
```

- **`beforePlace` 要渲染出来**，放在浮层前面：它在排版变化前的一刻看一眼原来的样子。
- **里面怎么标**。浮层唯一的子元素标 `data-motion-inner`：内容只按新位置排一次，不跟着边框逐帧换行。一行里没几样东西的（标题栏、输入框）标 `data-motion-live="名字"`，从原处走到新处。换了宽度就会重新换行的（对话、列表）标 `data-motion-fade="名字"`，旧的淡出、新的淡入，两份走同一条路。没有 `data-motion-inner` 的只动高度（手机弹层的 72% 和全屏）。
- **页面让位用 `MotionRoom`**，它就是页面那个元素。`id` 一变，新宽度当场排好，只排这一次，星图这样重的画布也只重画一次；画面从原来的中心滑到新的中心，底下垫一张旧画面（连画布一起拷）。靠边站的东西（左上角的路径、右边的卡片）写进 `parts`，各自从原处走到新处，否则途中会看见两份。关闭时加 `back`，和浮层收回一样快。不要用 CSS 过渡页面的 `right` 或 `width`：星图每帧重画一次，一帧约 100 毫秒。
- **画布上有一样东西是眼睛盯着的**（选中的那颗星）：画布自己的镜头也会挪它，按页面中心对齐就会看见两颗。在里面用 `useRoomMark` 报出它画在哪里（`all`、`chosen`、`at`），并在每次画完后叫一声（`watch`）；旧画面和新画布就在这一点上重合，整段路只看得见一颗。不报就按中心。位置都落在整像素上：半像素会让显卡现编一套着色程序，第一次多停一百多毫秒。
- **能很快排一次的页面用 `MotionWidth`**（课程页的题目），不用 `MotionRoom`：不拍画面，它自己的宽度每帧排一次，始终只有一份字。底部那一行只在某一种 `id` 下才有的（收着时的输入框）写进 `foot`，它从下沿出去、再从下沿上来；正好压在它上面的写进 `over`，一点点让出或收回那块高度；画起来重、多半只是跟着挪的（带公式的题）写进 `heavy`，路上单独占一个图层，不必每帧重画。
- **关闭时飞回去的输入框**：`anchor` 照常写。原处的那个更宽，副本里的边走边变宽；原处的那个在副本到达前看不见，但当场就能聚焦、能打字，一按下或一打字就立刻显出来。
- **两个页面里的同一个浮层**（在 `/ask` 点了一颗星，到星图上 Ask 已在旁边）：两边写同一个 `passes`，前一个随页面卸载，后一个在同一刻出现，就接着走。
- **浮层本身就是一页**（手机上的 `/ask`）：离开时调 `motion.seeOut()`，再照常跳转；一份副本自己落下去，跳转不等它。
- **减弱动效**：当场到位；换到别处去的（盖在页面上和站在旁边之间）短短淡入一次。

例子：`src/features/ask/AskHost.tsx`；测试 `tests/component/motionPlaces.test.tsx`、`tests/e2e-dist/askRoomMotion.spec.ts`。课程页：`src/features/chapter/StageAsk.tsx`、`tests/e2e-dist/askStageMotion.spec.ts`。

## 跟着内容走的浮层

一个浮层要陪着用户看好几处（Murmi 的引导气泡）时，不要每一步换一个新浮层淡入淡出。始终用同一个元素，让它从旧位置走到新位置：`useTravellingSurface({ role: 'companion' })`。参数在 `roles.ts` 的 `TRAVEL_ROLES`。

```tsx
const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion' })
traveller.to({ left, top }, { origin, up })  // 从它自己排版的位置算起；第一次从 origin 长出来，之后就是走过去
traveller.home(star, done)                   // 收回 star 里；给 null 就淡出

<aside ref={surfaceRef} className="fixed top-0 left-0 w-[360px]">
  <div data-motion-plate="top" className="底色、边框、圆角、投影" />
  <div data-motion-plate="end" className="同上" />
  <div className="relative">
    <div data-motion-part="words" className="relative"><MotionSwap id={step}>…</MotionSwap></div>
    <div data-motion-part="end" className="relative">按钮</div>
  </div>
</aside>
```

- **在弹簧上的是看得见的那个框**（左、上、宽、高），不是一段进度。长出、走动、收回途中随时可以再调 `to` 或 `home`：从当前位置、带着当前速度接着走，组件不用管打断。
- **位置由组件算，一次移动只调一次 `to`。** 目标还在动（镜头在飞、列表在滚、卡片正打开）时先不调，浮层停在原处；停稳了再走。逐帧调就成了追着跑。要一起动的（让位的按钮、圈住目标的环、腾出空间的画面）和 `to` 写在同一刻。
- **内容马上换**：`MotionSwap` 换 `id` 时，旧的淡出、新的淡入，位置和大小都不变，旧的立刻点不到也读不到。`id` 不变就是同一份内容在更新：每一步都有的按钮不要换 `id`，焦点才留得住。
- **高度跟着变**：新内容更高时当场长高，`up` 表示下沿不动、往上长；更矮时等下次出发再收。不缩放：底色是两块 `data-motion-plate` 错开，按钮那行（`end`）跟着下沿走。
- **底色可以从浮层中间开始**：Murmi 的头和肩探出气泡上沿，浮层上方留出这段空（`murmi-room` 的上内边距），两块 `data-motion-plate` 的 `top` 从它下面起。这段空算在浮层的大小和位置里，所以放位置、避让、`settledBox` 都不用另外算它；动效层自己量 `top`，不用传参数。写法见 `src/components/brand/MurmiStands.tsx`。
- 跨路由也要同一个元素，就把它挂在路由外面，由各页面告诉它说什么（例：`src/features/guide/GuideLayer.tsx`，挂在 `AppProviders`）。
- `traveller.place` 是它所在或正要去的位置，`traveller.size` 是排好版的大小。别处要量它，用 `settledBox`：走动途中得到的是要去的位置，正在离开的得到 null。

### 站在某样东西旁边的气泡

Murmi 的小气泡（星旁、按钮旁、输入框上方）也是它，role 同样是 `companion`。例：`src/features/starmap/components/MurmiBubble.tsx`。

```tsx
traveller.to(place, { origin: star })          // 长出来；星画在画布上，就给一个 { left, top, width, height, radius }
traveller.follow(place, { by: moved })         // 星被手指带着走了 moved px：一对一跟着
traveller.vanish()                             // 星出了屏幕：原地很快淡出
traveller.to(place, { back: true })            // 星回来了：原地很快淡入
traveller.home(star, onDismiss)                // 挥走：收回星里，然后才告诉父组件
```

- **坐标**从浮层自己排版的位置算起。放在一层的左上角，就是那一层的坐标；位置由 CSS 定（`bottom: 100%`、居中、排在一行里），就在 hook 里写 `from: () => 来源`，一上来就从那里长到自己的位置，不用调 `to`（例：`src/features/chapter/StageAskTip.tsx`）。来源给元素时不用换算。
- **跟手用 `follow`，不用 `to`。** `by` 是它依靠的东西这一帧移动了多少：位置移得不比这更远，就是跟着走，没有弹簧，出场途中也一样；更远就是换了一处（换到星的另一边、换了停靠边），自动走过去。已经在回家路上时，用 `shift` 把整段路一起平移。
- **说的东西不见了用 `vanish`，不用 `home`。** 没有地方可收，又可能马上回来。
- **父组件一下子拿掉它**（换了状态、点了链接）：写 `linger: 'copy'`，留一份点不到、读不到的副本收回来源；来源也没了就淡出。整页都换掉时没有副本，跳转不等它。装着它的浮层自己有副本时，也不会多出一份。
- **站在内容中间的**（手机星卡里的提示）：外面包一个 `<div data-motion-room className="relative">`，浮层 `absolute` 放在它左上角。这块地方的高度跟着浮层一起张开、合上，下面的内容平着让开，不跳。父级有 `gap` 时给它同样大的负 margin（`-mb-3`），合上时就一点不占。浮层的 `top` 写成负的，伸到这块地方上面的那段不算在它的高度里（`StageAskTip` 里 Murmi 的头）。

## 原地换内容的卡片

一张停在原处的卡片改说另一样东西（星图里换一颗星，星卡不关）：元素不换，里面用 `MotionSwap role="card"`，卡片自己用 `useFollowingHeight` 跟着变高变矮。

```tsx
const card = useFollowingHeight<HTMLElement>({ id: star.unitId, role: 'card' })
<article ref={card} className="absolute 底色、边框、圆角、投影、最大高度、滚动">
  <MotionSwap id={star.unitId} role="card" className="flex flex-col p-5">…</MotionSwap>
</article>
```

- 卡片**当场就是新的高度**，新内容当场能点、能聚焦、能读；在弹簧上的只是垫在它后面的一块底色（`data-motion-ground`）和裁切的下边。所以别处量它（引导、让位的控件）量到的总是排好的样子。
- 只有 `id` 变了才走；同一份内容变长变短，直接是那么高。
- 内边距写在 `MotionSwap` 的类名上，不写在卡片上：退场的那份是绝对定位，靠它才对得齐。
- 连着换很多次也只留「现在的」和「正在退的」两份：还没露面就又被换掉的，直接拿走。
- 焦点原本在旧内容里时，由组件自己接（例：`StarCard.tsx` 的 `useFocusStays`）。
- `takeCopy` 会先让正在换的内容到位，副本里不会有半透明的字。

例子：`src/features/starmap/components/StarCard.tsx`、`StarSheet.tsx`（高度归 `sheet` 管，只用 `MotionSwap`）。

## 边上的文字换了

标题、标签、路径这类短文字说的是「你在哪」。换成别的内容时不要一帧切掉，也不要在组件里另写过渡，用下面几样（角色 `heading`）：

```tsx
<div className="relative">
  <MotionSwap id={region} role="heading" order={regionsLeftToRight}>…标题一整块…</MotionSwap>
</div>
<MotionGlide id={region} role="heading">…旁边或下面的控件…</MotionGlide>
<MotionAside away={cardOpen} role="aside">…给卡片让位的一叠…</MotionAside>
```

- **`MotionSwap` 的 `order`**：这些 `id` 从左到右的次序。换到后面的一个，旧字往左退一小段、新字从右边进来；换到前面的，反过来。次序要和画面走的方向一致（星座按画布上的次序，星按学习次序）。任何一个不在 `order` 里就只淡，不移动：进到里面、退回全貌是远近，不是前后，就这样写（全貌的 `id` 不放进 `order`），镜头已经在推拉，字再横着走会说错方向。距离是角色的 `shift`。外面一层要有定位（`relative`）：退场的那份钉在原来的位置和宽度上，新内容更宽更窄都不拉动它。退场的那份没有 `id`，页面上不会有重复的 `id`。
- **连着快速地换**：两次相隔不到角色的 `run`（毫秒），算一口气换下来的。新的不从零开始，接着上一个已经显出来的程度往下走，上一个当场拿掉；`MotionGlide` 也当场到位，不落在字后面。所以一直按着也总有一个名字读得到，不会一直空着，也不一闪一闪。`run` 要比新字显出来所需的时间略长，否则稍慢的连按又会闪。
- **`MotionGlide`**：文字的宽高变了，旁边的东西会被排到别处。`id` 和文字用同一个，它就从原来画着的地方滑过去；别的原因引起的移动（窗口改大小）不滑。
- **`MotionAside`**：给别的浮层让位的一块。`away` 时当场 `hidden`（不卸载，状态还在），淡出的是一份副本；回来时当场就在，等让位的对象快没了才显出来。子元素可以和 `away` 在同一次渲染里一起去掉。它自己要有框（`absolute` 写在它身上，不能只写在里面那层），不然没有东西可拍。别处按 `data-*` 找它、给它让位的，`away` 时把这些属性也去掉（副本的最外层本来就不带）。副本插在它自己后面，上下层次不变：原来压在它上面的，退场时还压着。要到第一帧之后才知道在不在的，先不挂 `MotionAside`，知道了再挂：第一次出现不该有进场（`StarMapView.tsx` 的 `layersKnown`）。
- **给控件让位、摆取景的，用 `settledBox(element)` 量**，不用 `getBoundingClientRect`：它给的是排好的位置，不含还在走的那段；退场的旧字和副本给 `null`，不占地方。查找元素的选择器自己排除 `[data-motion-copy]`，也排除在它里面的（`.closest('[data-motion-copy]')`）。
- **整幅画换成另一幅（从全貌落到星球地面，再回去）**：两幅各包一层 `MotionAside`，角色 `scene`：旧的先暗下去，新的才亮起来，都不移动，因为这是远近，不是前后。新画自己有进场（降落）时，`scene` 只管开头的亮起，不碰它的拍子。两幅底下若还有画布，中间垫一层同色的底（`StarMapView.tsx` 的 `data-starmap-tree-sky`，角色 `cover`），否则两幅都半透明时画布上的旧图会闪一下。
- **在同一片地面上从一处走到下一处**：地面不动，站在上面的东西从旁边走过去（现在的星球地图不走，一张淡出另一张淡入，也用这几层）。按层分开，每层各包一个 `MotionSwap`，同一个 `id`、`order`、`pivot`、`scroller`，它们就是一个动作：`ground`（地面本身，两处几乎一样：新的当场垫在底下，旧的从上面淡掉）、`terrain`（地形、路、车、云，两份会叠着看见一小会儿）、`signs`（有字的，一份看不清了另一份才来，不会有两套名字）。
  - 距离是角色的 `sweep`，按画面宽度的比例，旧的和新的在同一条路上同速走，始终隔着这么远。给了 `pivot`（圆心和半径）就沿这个圆走，圆形的裁切边不会露出来。
  - `scroller`：换的时候外面若把滚动条拨回开头，退场的那份仍留在原来看见的位置。
  - 外面包一层 `overflow: clip`，走出边界的部分不会撑出滚动范围。只动 `transform` 和 `opacity`，走的时候才各占一个图层。
  - 途中要量位置，用 `atRest(element, () => …)`，里面读到的是排好的位置（转过的框不能靠减位移还原，`settledBox` 遇到时也这样量）；`LEAVING` 是退场那份的选择器，数按钮、找元素时排除它。
- **换成并排的另一个，但组件要留着（换学科：整棵星座树往旁边走）**：用 `MotionTurn`，`id`、`role`、`order` 和 `MotionSwap` 一样。区别在谁留下：`MotionSwap` 换 `id` 会重新挂载里面的东西；`MotionTurn` 里一直是同一个组件，选中了哪个、滚到哪里、焦点回到哪里都由它自己接着管，往外走的是旧画面的一份静态副本。副本点不到、读不到、没有 `id`，最外层的 `data-*` 也去掉；按 `data-*` 在整页里找东西时仍要排除 `[data-motion-copy] *`。
  - 星座树用 `signs`：两棵都带名字，一棵看不清了另一棵才来。同一幅画的几层（树、路线按钮）各包一个，给同样的 `id` 和 `order`，就是一个动作；不属于哪一科的（夜空、角上的按钮、灯塔面板）留在外面，不动。
  - 途中排好的位置和画着的位置不同：`onMoving` 说什么时候在路上、什么时候到了，要指着里面某处的（点亮、引导）等它到了再量。
  - `order` 按学科在切换器里的次序。只知道方向、没有一整排次序时（转盘和方向键从末尾绕回开头），用 `orderOf(from, to, way)`：1 往后，-1 往前，0 只淡。
  - 副本里正在走的 CSS 动画和 SVG 动画接着走，不从头再来（所有副本都这样）。
- **不想在两幅画之间露出来的底图**，垫一层角色 `cover` 的 `MotionAside`：盖上比第一幅退得还快，第二幅走完才揭开。
- 接管这块地方的浮层用 `useMotionSurface({ role: 'surface', origin: 'top' })`：从自己的上沿往下展开，关闭时收回上沿，标题从头就在，里面什么都不移动。

例子：`src/features/starmap/components/StarMapView.tsx`（全貌与星座的页头、右上角一叠、路径、四角的按钮、星座树与转盘整层的来去，进出星球地面）、`planetMap/PlanetMap.tsx`（从一张星球地图换到另一张）、`ConstellationNav.tsx`（两边的名字和箭头）、`ConstellationTree.tsx`（换学科，`MotionTurn`）、`CarouselCard.tsx`（转盘的标题和卡片，`MotionTurn`）、`StarCard.tsx`（`origin: 'top'`，换星时带 `order`）。

## 画布上一幅换成另一幅

画布里没有元素可以包 `MotionSwap` 时，用 `createHandover(role)` 拿同一个角色的数：旧的先退，看不清了才画新的，和上面的标题、卡片同一拍。

```ts
const handover = createHandover('heading')
handover.change(now)   // 从这一刻起换成另一幅
handover.step(dt, now) // 每帧，running 时要下一帧；换之前的那段时间不算
handover.leaving       // true：还画旧的；false：画新的
handover.seen          // 画的这一幅显出几分
handover.under         // 垫在底下、只是变色的东西走到几分，从换的那一刻算起
```

- 同一刻只画一幅，不会有两套字叠着。
- 底下不该变暗的（底色、背景星、地平线）单独画一份，按 `1 - seen` 盖回画上，见 `canvas2d.ts` 的 `floorCanvas`。
- 等旧的退完的时候又有别的动作：`land()`，新的当场接上旧的那点亮度。相隔不到角色的 `run` 再换，也是当场换，不从零开始。

例子：`src/features/starmap/engine/starMapEngine.ts` 的 `turnTo`（转盘隔得远的跳转）。

同样，画布里要挪开的东西用 `createSlide(role, near)`，就是没有元素的 `MotionGlide`：数据当场是新的位置和大小，画的时候加上它还差多少。

```ts
const slide = createSlide('room', { y: 0.25 })   // near：差得比这少就算到了
slide.from({ y: was.y - now.y })   // 换了位置：从眼前画着的地方、带着现有的速度继续
slide.step(dt)                     // 每帧，running 时要下一帧
slide.at.y                         // 画的时候离新位置还差多少
```

**给会走动的气泡让地方**用角色 `room`，和气泡出来、回家同一个速度：画布用 `createSlide('room', …)`，旁边的元素用 `<MotionGlide role="room">`，`id` 写气泡占着哪一段（没有就空着）。例：手机转盘的星座、标题、箭头（`starMapEngine.ts` 的 `slotMove`、`CarouselCard.tsx`）。

滚动区末尾给气泡留的一块也这样：内边距当场就是新的，里面的内容整个包一层 `MotionGlide`，`id` 是留了多高；要自己把滚动条拨到底的写在 `settle` 里，它在排好之后、量之前调用。学生自己往上翻过的，内容没有挪，就不动。例：`AskPanel.tsx` 的对话。气泡要收回去的按钮在里面时不用另外处理：`home` 和副本去的是那个按钮最后停的地方，不是途中画着的地方。

## 选中的标记沿路线走

画布上一条路线，选中的那一站有一圈标记；换一站时，这一圈沿画出来的线走过去：`createRouteMark('choice')`（`src/motion/routeMark.ts`），参数在 `ROUTE_MARK_ROLES`。

```ts
const mark = createRouteMark<string>('choice')
// 每帧：
mark.to(chosen, geometry)       // 没有选中传 null
const more = mark.step(dt)      // 返回还要不要下一帧
mark.marks(geometry)            // at 为 null：停在 goal 上，画那一站自己的标记；否则画在 at
mark.share(stop)                // 这一站从别的站里突出多少，退暗、字重跟着它
```

- `geometry` 由画的人给：`way` 是两站之间经过哪几站，`leg` 是相邻两站画出来的线，从圆心到圆心。它只记走到哪一段的几成，镜头在动也贴着线。
- 远近用时差不多（约 0.4 秒），不冲过头；途中再换，从当前位置带着速度接着走，回头也不跳。
- **没有线连着就不编一条路**：在旧的那里淡出，在新的那里淡入。
- 落地那一帧要和静止的画法一个像素都不差：路上的样子用 `looks` 按比例混，静止时交回那一站自己画。
- 减弱动效、拍成图片时调 `jump`。

例子：`src/features/starmap/engine/starMapEngine.ts` 的 `stepRing`，`src/features/starmap/render/constellation137.ts` 的 `chosenRings`。

## 一排里的一个，横着拖

一排东西一次只看一个，占满画面，横着拖或横滑换下一个：`createPull('neighbour')`（`src/motion/pull.ts`），参数在 `PULL_ROLES`。它只算偏离原处多少，画面怎么挪由用的人做。

- `grab` / `move`：跟手；`sides` 说哪边有下一个，没有的那边越拖越紧。途中按住就停在手下。
- `release`：给出 -1、1 或 0。去下一个时，用 `aim` 把偏离换算成离下一个的原处多远，速度接着用。
- `step`：每帧调用，返回还要不要下一帧。停下时偏离正好是 0。
- 减弱动效时不调 `step`，松手直接放到位。

例子：`src/features/starmap/engine/starMapEngine.ts` 的 `beginPull`、`endPull`。

## 能滚的一片，用鼠标拖

上下滚动的一片，鼠标按住也能拖：`useDragScroll(scroller, { except, reducedMotion })`（`src/motion/useDragScroll.ts`），参数在 `SCROLL_ROLES`。滚动仍是原生的，滚轮、键盘、滚动条和手指照旧。

- 把 `onPointerDown` 挂在滚动的元素上；没有东西可滚时不挂。`except` 是一个选择器，按在那些东西上不算拖。
- 挪动不到 `tapSlop` 仍是点击；拖过之后，松手带出的那一下点击不作数，之后的照常。
- 松手时还在动，就顺势滑一小段；按下、滚轮、按键、别处改了 `scrollTop` 都会让它停。自己调平滑的 `scrollTo` 之前先调 `stop()`。
- 拖着时元素上有 `data-drag-scrolling`，光标是 `grabbing`；能拖时的 `cursor-grab` 由用的人写。

例子：`src/features/starmap/components/ConstellationTree.tsx`。

## 沿路线走的光

画布上一条有先后的路线，用光从一站递到下一站，说明先学哪个：`createLightFlow('guide')`（`src/motion/lightFlow.ts`）。组件只选角色名、给出路线；快慢、停留、光的大小都在 `roles.ts` 的 `LIGHT_ROLES`。

```ts
const light = createLightFlow('guide')
// 每帧：
const more = light.step(now, wanted)     // wanted：这会儿该不该走；返回还要不要下一帧
light.lay({ legs, current, stops })      // 这一帧路线画在哪
light.draw(ctx, { ink, scale })          // 画完各站之后
```

- `legs[i]` 是第 i 站到第 i+1 站画出来的线，一串点；弯线先取成点。`current` 是正在学的那一站，没有给 -1。`stops` 可以不给，光照样走，只是没有「接住」。
- **它自己决定走哪段**：先完整走一遍，再隔几秒从上一站往 `current` 递一次；没有 `current` 就走完一遍停下（`finished`）。
- **打断**：把 `wanted` 传成 `false`，它带着现有速度收到最近一站，不要自己隐藏或重置它。路线要离开画面时第三个参数传 `true`，边收边淡。再传 `true` 就接着走；隔了 `away` 才从头走。
- **页面隐藏**时不会再有帧，要自己调一次 `step(now, false)`，它才知道离开了多久。
- 它是常驻动效，占 `ATTN_MAX_LIVE` 的一个名额：同一画面上别超出。
- **减弱动效**时不要 `step`，改画 `drawRouteArrows(ctx, legs, colourOf)`：每段正中一个小箭头。
- 颜色用 `--starmap-flow`（光头）与 `--starmap-ice`（尾巴、余辉）；不要用金色，金色只表示学过。

例子：`src/features/starmap/engine/starMapEngine.ts` 的 `stepLights`，`src/features/starmap/render/constellations.ts` 里的 `lay`。

## 从一页到另一页（From page to page）

两个路由页面之间共用一段进度：0 是离开的页面，1 是去的页面，途中随时能反向。`PassageHost`（`src/motion/PassageHost.tsx`）常驻在路由之上，拿着进度和两层画面，页面卸载、重挂都不影响它；同一时刻只有一段。

**跳转不等它。** 链接照常是链接，地址、焦点、后退键在点击时就生效；转场只是盖在上面的画面，两层都不收点击、读屏看不到。不要写「动画结束再 navigate」。

```tsx
const passage = usePassage()
<Link to={to} onClick={() => passage?.start((controls) => myScene(controls))}>…</Link>

// 两端的页面各说一声自己在：名字随场景自己定
usePassagePage('chapter', rootRef)
```

- **场景（`PassageScene`）由功能自己写**，放在 `features` 里，只负责「进度是 p 时画成什么样」：`frame(p, presence)`。出发时返回 `null` 就是没有可演的，页面直接出现。例：`src/features/starmap/planetMap/islandZoom.ts`（朝一座岛放大，进到岛内）。
- **`endAt(path)`** 说一个地址是哪一端；`'aside'` 是两端之外、但还会回来的页面（章节里的某一课）；`null` 就此作废。浏览器的后退、前进靠它反向，不用另接。
- **目的页面还没好**：`reach` 返回现在能走到哪儿，先飞到那里停着，不耗帧；页面每次渲染（`usePassagePage`）会再问一次。`patience` 是最多等多久，超过就淡出、露出真页面；要一直等到页面自己开口，返回 `Infinity`。
- **离开的页面**在卸载前会收到 `leaving`，这时用 `takeCopy` 留一份静止副本；画布的内容副本里没有，要自己拷位图，只在出发时拷一次。
- **真元素上的样式**一律经 `createPaint()` 写，`rest` / `drop` 时 `clear()`，页面就和没演过一样。
- **到了一端**，1 那头留着返回要用的东西，0 那头整段作废。返回时 `wake` 说还能不能演：窗口变了、东西变了，就返回 `false`。
- 切到后台、窗口改变大小、去了别的页面：立即结束。减弱动效：`frame` 只会收到两端的进度，`presence` 先到 0 再回 1，总共 200 ms；途中改设置也对。
- 页面到达时自己要播的东西（星图的点亮）等 `usePassageTo(0)` 变成 `false`（参数是这一页在哪一端）。

### 由浏览器自己播的转场（film）

目的页面一渲染就占住主线程几百毫秒时，逐帧画的转场会停在半路。这时场景带上 `film`（`src/motion/film.ts`）：从几个时钟算出每个部件到结尾的全部位置，一次交给浏览器，只动 `transform` 和 `opacity`，主线程忙也照播。例：首页按下学科星球降落到学科页，`src/features/solarSystem/landing/landing.ts`。

- `createFilm(name)`：`play(parts, plan, onEnd)` 从此刻按计划播，再调一次就是改计划（反向、加快、等待）；`join(parts)` 给正在播的计划补上部件；`clocks` 是现在走到哪里。每个部件是一个纯函数 `at(clocks)`。
- 场景的 `film.play(goal, arrived)` 自己等两端的页面，最后一幅画就是真页面时调 `arrived`。减弱动效下不用它，仍走 `frame`。
- **跳转晚一两帧**：`passage.start(scene)` 之后用 `passage.thenGo(() => navigate(to))`，等第一帧画出来再换地址。在那之前按 Escape 就不走了；窗口变化或切到后台则立即过去。
- 第一帧要小：大块的画面用 `afterPaint` 推迟到第一帧之后再加，否则第一下就不跟手。
- 平着画、再拉高的部件会露出棱角：浏览器只在第一次画一遍。看不见的时候就让它保持原大小。
- 页面用 `usePassageTo(1, '名字')` 只认某一个场景；内容画好了用 `passage.page('名字', element)` 说一声。

降落的时间在 `roles.ts` 的 `LANDING_ROLES`（`full` 第一次打开某一科，`short` 之后，`back` 返回）和 `LANDING_TURNS`。每科地面上摆什么在 `landing/lands.ts`，图都取自各科星球地图已有的景物。测试：`tests/component/motionFilm.test.tsx`、`landingCamera.test.ts`、`subjectLanding.test.tsx`、`tests/e2e-dist/subjectLanding.spec.ts`。

参数在 `roles.ts` 的 `PASSAGE_ROLES`。测试：`tests/component/motionPassage.test.tsx`（进度）、`tests/component/planetMapView859.test.tsx`（进岛的放大）。

## 进度环变成完成的标记

一个画成进度环的东西学完了，就在原位变过去：环从真实进度走满，收进圆芯，圆芯长成新形状，通到它的线随后描上色。`igniteAt('star', ms, from)`（`src/motion/ignite.ts`）是时间的纯函数，同一毫秒总得到同一个画面，调用方只需记住从何时开始；各段的窗口都在 `roles.ts` 的 `IGNITE_ROLES`。

```ts
const look = igniteAt('star', now - at, from) // from：点亮前的真实进度 0..1；at 可以在将来
look.ring   // 环走到哪   look.fold  // 环收进圆芯多少   look.core  // 圆芯多大
look.shape  // 圆芯长成新形状多少   look.glow // 背后暖光多亮   look.line  // 通到它的线描了多少
igniteWords('star', now - at) // 旁边那句话的不透明度
```

- **只画一层**：播放时用它代替原来那颗星，不要叠在上面。开头等于「学习中」的画法，结尾等于「已点亮」的画法。
- **在 `peak` 那一刻换数据**：计数、名字变金都在这时；画面照旧按同一个 `at` 往下走，不要重新开始。
- 线、名字与它的距离用 `ignitionReach`，跟着形状变，不要按状态一下子换。
- 播放时别让 `createLightFlow` 走（`wanted` 传 `false`），两束光不同时出现。
- **减弱动效**时不调用，直接画完成的样子。

例子：`src/features/starmap/render/ignition.ts`（画），`src/features/starmap/engine/starMapEngine.ts` 的 `ignite`（计时），`src/features/starmap/lighting/LightingOverlay.tsx`（何时开始、旁边那句话）。画面上只有星座的行星、看不到那颗星时（学科星座树、小学档的路），光从行星背后亮起：`usePlanetGlow`（`src/features/starmap/lighting/usePlanetGlow.ts`）加类名 `.planet-glow`，行星的进度环在 `peak` 那一刻收进这颗星。

## 自己拼起来的一幅画

一幅画第一次出现时分几拍拼成（降落到星球）：页面照常画出完成的样子，把元素借给 `playSequence('landing', cast, onEnd)`（`src/motion/sequence.ts`）从起点动到原位。每一拍的时间、曲线和关键帧都在 `roles.ts` 的 `SEQUENCE_ROLES`；`cast` 按拍名给元素，同一拍有好几个时按给出的顺序一个接一个。

- **播完或 `cancel()` 后什么都不留**，元素就是页面画的样子。`onEnd` 只在播完时调一次；跳过由组件自己决定，调 `cancel()`。
- 由浏览器播放，不逐帧跑脚本。会动的东西各自是一张独立的图（一个 `<svg>`），只动 `transform` 和 `opacity`；画线（`strokeDashoffset`）会重绘，只用在小图上。
- 播到一半整页就要走（浏览器后退）：`whenCopied(() => root.current, playing.freeze)`，拍副本前每个元素把此刻的样子写进自己的 `style`，淡出的就是播到那一刻的画；`cancel()` 会把 `style` 还原。
- 在 `useLayoutEffect` 里开始，否则会先闪一下完成的画面。`canPlay()` 为假（jsdom、后台标签）或减弱动效时不要播，直接算完成。
- 要停在某一刻截图：`getAnimations()` 里 `id` 是角色名的，全部 `pause()` 再设同一个 `currentTime`。

星球地图上刚学会一处时用的是 `hop`（打勾，火箭飞下一段），规矩相同；到站后的事放在 `onEnd` 里（`src/features/starmap/planetMap/useMapMotion.ts`）。

之后还轻轻动着的小东西（星球地图的海波 `ripple`、云 `drift`、火箭 `hover`）用 `keepMoving('ripple', elements)`，参数在 `IDLE_ROLES`；页面隐藏时它自己停，减弱动效时不要调用。它是常驻动效，占 `ATTN_MAX_LIVE` 的一个名额。

收藏册里新收集的星球用 `collect`（#871）：星球转进来，金圈画满（`src/features/collection/PlanetBadge.tsx`）。

小岛里（#859）用同一套：进岛 `islandEnter`，学完一课回来 `islandStep`（石头变金、路往前铺、Murmi 走过去，起点由 `--from-x` / `--from-y` 给出），常驻的 `afoot`（当前石头和 Murmi）与 `ripple`（水纹）。调用处是 `src/features/chapter/island/useIslandMotion.ts`。

例子：`src/features/starmap/surface/useLanding.ts`（计时、跳过）、`LandingScene.tsx`（分开的图）。

## 一道题到下一道题

答题的几个时刻用同一组件拼，课里（`LessonStage.tsx`）和复习里（`ReviewSession.tsx`）调用的是同一套。共同的规矩：新内容当场就能用、能读、有焦点，动的只是画面；离开的是不能点、读不到的副本；连着按也不等动画。

- **换一整块（下一题、跳过、课完成）**：`MotionTurn` 加 `role="step"`，旧的往左走开，新的隔一栏的宽度从右边跟进来（手机上是整个屏宽，宽屏最多 760px），同一条弹簧。两份从不叠在一起，所以不靠淡化来分开，每一帧都有一份读得清。次序用 `useOnward(id)`，每换一次就往前一格；要往回走传 `-1`。外面套一层 `overflow-x: clip`，免得手机上出横向滚动、旁边有别的东西时压过去。旁边紧挨着别的东西（复习的队列）时，路上给两侧加一道渐隐，免得卡片断在一条直线上，见 `ReviewSession.tsx` 的 `CARD_MASK`。里面大半是藏着的（复习里整队的卡片都挂着）就给 `shows` 一个选择器，只拍看得见的那张：整队 20 张都拍，慢机器上一帧要几百毫秒。整页滚动的地方（复习）再包一层 `<MotionPlace id role>`：新的更短、滚到底的页面撑不住现在的位置时，它把高度慢慢还回去，页面不会跳一下。
- **中间多出一块（对错、提示、收起的短文、多出来的按钮）**：`<MotionUnfold open role>`。`open` 和里面的内容在同一次渲染里变。它撑开的是真的高度，所以上下的东西自己让位；里面的字只是被裁，不会压扁；走到一半可以掉头。角色有三个：`reply`（对刚才那一下的回应）、`text`（折叠的文字）、`control`（一排里来去的按钮）。
  - 它在自己的位置打开：从上面那样东西的下边沿滑出一小段、淡入，收起时原路退回。上沿一直裁着，任何一帧都不压在题目、选项、提示上，也不从它们背后露出来。不要让它从远处飞过来：路上隔着学生正在读的字，看着像画面出错。它和起因的联系交给起因自己：核对过的选项变色（`answerControls.tsx` 的 `judged`）。
  - `gone`：收起时连父级的 `gap` 也不占。
  - 朗读区（`role="status"`）放在里面、一直挂着，只换内容；副本在朗读区外面，不会再读一遍。
- **把新出来的滚进视野**：它还没到位时量不准。先问 `asItOpens(element, step)`：返回 `true` 就在每一步里滚掉「还差的那段」的 `share`；返回 `false` 说明已经到位，照平常滚。学生自己一滚就停。例子：`answerControls.tsx` 的 `revealVerdict`。
- **按钮上的字换了**：`<MotionLabel id>`，两行字交叠淡过，宽度跟着变，按钮本身不重挂、不闪。数字加 `count`（`Numerals` 的 `moving` 就是它）。
- **一样小东西来或去、位置不变**：`<MotionFade name>`，照常条件渲染，走的时候留一个淡出的副本。
- **进度从旧值长到新值**：`useRising(to, from)`，只在出现时走一次。

减弱动效：`MotionTurn`、`MotionLabel` 按上面几节的规矩；`MotionUnfold` 打开时位置当场让好、内容淡入，收起是一步。

## 什么时候不加

高频操作（切标签、勾选）、键盘触发的切换：立即生效，或只用按压反馈。换题和对错反馈有动效（见「一道题到下一道题」），但内容、焦点和按钮都当场生效，不等它。动效要说明「从哪来、到哪去」；说明不了的就不加。边打字边变的结果列表也不加：只有面板本身开、关时动。

## 减弱动效

由 hook 统一处理，组件不用判断：`useTravellingSurface` 直接出现在新位置，200ms 淡入；其余开关都是 200ms 线性淡入淡出，没有位移、缩放和背后后退；拖动仍然跟手。没有布局（jsdom）或标签页在后台时立即完成。测试里要看过程，用 `tests/fakes/layout.ts`。这台 Windows 若关了系统动画，浏览器会报告减弱动效，截图时显式指定 `reducedMotion: 'no-preference'`。

## 守卫

`tests/component/motionGuard.test.ts`（随 `npm test` 进两道门禁）和 `npm run check:motion` 跑 `scripts/check-motion.mjs`，在 `src/`（除 `src/motion`、`src/dev`）里拦新增的：写死的动画时长、自定义 `cubic-bezier`、`@keyframes`、浮层自写的进退场、绕过 `@/motion` 的导入、`element.animate()`，以及没有减弱版本的循环（#971）：Tailwind 的 `animate-spin|pulse|ping|bounce`，和值里写着 `infinite` 的 `animate-[…]`，变体链里要有 `motion-safe:`（`motion-safe:animate-spin`、`md:motion-safe:…`、`motion-safe:md:…` 都行；旁边得有文字说明状态，减弱动效时图标静止）；内联 style 里 `animation` / `animationIterationCount` 写成带 `infinite` 的字符串也算；CSS 里 `infinite` 的动画要么写在 `@media (prefers-reduced-motion: no-preference)` 里，要么在同一文件的 `@media (prefers-reduced-motion: reduce)` 里用同一个选择器停下，内容动画也一样。看不到的：运行时拼出来的内联值（变量、带 `${}` 的模板、条件表达式），以及在 style 对象之外用 JS 设的循环。已有的记在 `scripts/motion-baseline.json`，按文件和内容记，只减不增；改掉一处后跑 `node scripts/check-motion.mjs --prune`。内容动画（角色、提醒、星星呼吸）在脚本的 `CONTENT_ANIMATIONS` 里写名字和理由；单个误报在那一行写 `motion-ok: <理由>`。

另外两种（#992）：内联样式的值是表达式时（`open ? 'opacity 300ms' : undefined`）逐个字符串查时长；SVG 的 `<animate…>` 写 `repeatCount="indefinite"` 时，SMIL 不听 `prefers-reduced-motion`，所在文件必须自己读减弱动效（`usePrefersReducedMotion`），减弱时不渲染它。`src/lib/attention.ts` 是 `--attn-*` 令牌的源头，和 `brand-tokens.css` 一样可以写曲线。基线已经清零，以后只能一直是空的。
