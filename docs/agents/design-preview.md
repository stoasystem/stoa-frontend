# 本地设计预览（#115）

在开发服务器上、**不连任何后端**，以一个已登录的演示学生打开 #114 范围内的界面，并出三种视口的截图对照。只在开发服务器上存在，不进生产包。

## 启动

```bash
npm run dev -- --host 127.0.0.1 --port 5173
```

| 页面 | 地址 |
| --- | --- |
| 单个界面 | `/src/dev/preview.html?surface=map&points=1000` |
| 任意路由 | `/src/dev/preview.html?path=/chapter/demo-sine-cosine&lang=de` |
| 三视口并排（实时） | `/src/dev/preview-compare.html?surface=map&points=1000` |
| 三视口并排（截图，改前 / 改后） | `/src/dev/preview-compare.html?mode=shots&surface=map&before=<集>&after=<集>` |

预览挂的是**真实**的 `AppProviders`、`AuthBootstrap`、`AppRoutes`（由 `routeManifest.ts` 生成，与生产同一份路由与守卫）和 `AppLayout`，只是路由器换成 `MemoryRouter`。所以评审看到的就是会发布的那套页面；在页面里点来点去会改写地址栏的 `path=`，刷新停在原处。

## 参数

- `surface`：见下表；与 `path` 同给时 `path` 优先。
- `points`：演示天空 `src/dev/demo/sky/demoSky.ts` 的星数 `10` / `1000` / `2000`，默认 1000，只影响化学；数学、物理、德语、英语一律是真实知识库（98 / 35 / 52 / 83 点，数学加演示知识点、物理加「Refraction」，#747，见下文「星团」）。
- `lang`：`de` / `en` / `fr` / `it`；不给时按浏览器语言。界面文字和演示内容（章节、对话、通知、星名）同一种语言；在 /me 或账号菜单改语言后，后续请求也按新语言作答。
- `signedIn=0`：以未登录访客打开（`login` 默认如此）。
- `longNames=1`：（仍是星团以前的演示天空，经预览自己的星图数据源，见下文「星团」）星云用四语里最长的名字（经预览自己的星图覆盖，`withLongNebulaNames`）；全景只画悬停的那团星云名，放大后（#134 按星云屏上大小淡入）才看得到。
- `newcomer=1`：（仍是星团以前的演示天空，经预览自己的星图数据源，见下文「星团」）新生的天空（`src/dev/demo/sky/newcomer.ts`）：零点亮、零进行中，所有星都可开始（ADR 0004）；每个在修学科按 #474 推荐外缘里课程顺序上的第一颗，数学是「Integers」（占位星，没有章节）。用来看首次落点（方案 A，`docs/research/user-onboarding-design.md`）。演示知识点跟着页面里完成的课时走：做完它的课时就点亮，推荐随之移动。新生的资料里没有年级、也没有勾科目，所以落点之前先出现「关于你」（#591）：年级下拉的选项和四语名称来自演示后端的 `choices.grade`（与后端 `message_catalog` 同一份，前端不另存），科目按星图的星系列出、在修的预先勾上；「Fertig / Done」写进演示后端的资料（`PATCH /students/me/profile`，年级只收列表里的码值，形如码值但不在列表里的答 422 `profile_choice_unknown`，与 stoa-backend#310 一致），之后按年级推荐：选中学年级（初中：7–9 年级或「Sekundarstufe I」；高中：「Sekundarstufe II」，演示后端的年级列表最后一项，stoa-backend#419）时数学推荐换成演示知识点（reason `grade`），镜头落到三角函数星云，气泡说「For your year group, start here: Sine and cosine」，能直接「Start this star」；选小学年级时仍是「Integers」，气泡同样说按年级。勾了科目之后不再问「在学哪科」（方案 B）。「Später / Later」或 Esc 跳过：照旧落到「Integers」，修多科时照旧问在学哪科；本标签页内不再问。新生也没有问过任何问题：Ask 里没有演示对话（只有在页面里新建的），所以练习页会出现第一次的提示（#586），第一次打开 Ask 时会有 Ask 的首次导览（#677，见下文 `onboarding`）。`map-newcomer`、`onboarding`、`lesson-first` 界面自带这个参数。
- `aboutYou=later`：本标签页里「关于你」（#591）已按过「Later」，新生直接看到后面的落点；`map-newcomer` 自带。
- `guide=fresh`：演示账号还没看过星图的引导（#747、#756、#787）：Murmi 引导（guide）还没开始过，所以第一次到星团化的全景时第一段自己开始；全景上的星团提示和缩放提示也都会出现。不带这个参数时这些都记作已看过（引导记作已开始，写进预览自己的 localStorage），别的界面照旧不出引导，引导只从左下角星星的菜单里开始。`map-newcomer`、`onboarding`、`guide-map` 自带。`guide=toured`：同上，但引导记作已开始，所以老用户看到的是普通的星团提示；`map-cluster-hint` 自带。
- `guideStage=<段>[.<步>]`：星图一出来就从这一段（`map` / `practise` / `ask` / `classroom` / `advanced`）的这一步开始引导（#787），如 `map.main`（路线场景上的第一步）、`practise.star`、`ask.add`、`classroom.chat`（演示课堂里的一步，路径要是 `/classroom/demo`）。步骤 id 见 `src/features/guide/guideModel.ts` 的 `GUIDE_STAGES`。
- `guideTalk=ask|later|done`：两段之间 Murmi 在左下角星星旁说的话（#787）：`ask` 是「Continue with the next part?」（Yes / Not now），`later` 是「Come back any time」（OK），`done` 是第五段走完时的「引导走完了」（OK）。在演示课堂里，这些话在页面左下角说。
- `hoverCluster=<星团 id>`：星图全景上让这个星团一直显示鼠标悬停时的金圈（#787：加粗、发光、轻微呼吸，旁边「Lernroute öffnen」标签），像鼠标停在它上面一样，方便截图（截图脚本没有鼠标）。id 如 `geometry`、`numbers`（见 `src/features/starmap/route/clusters.ts`）。只影响金圈和标签，不改光标，也不改点击；放大离开全景后照样淡出。
- `period`：使用期限提示（#616，stoa-backend#343）。`soon` 剩 3 天（家长付）、`today` 最后一天、`expired` 已到期（自己付）；不给时期限在几个月后，不出横幅。`expired` 时提问框也停用（#615）。演示后端的 `GET /students/me/entitlement` 和 `GET /parents/me/usage-period` 都按它作答。
- 语音提问（#697，`src/dev/preview/voice.ts`）：`voice=on` 表示家长已允许演示学生用语音提问（不给时和真孩子一样是关的，麦克风只显示系统听写说明）；麦克风默认是替身：页面自己用 AudioContext 发一个轻声音调，真实的录音（Web Audio 加 audio worklet，#726）照常把它写成 16 kHz 单声道 WAV，不弹权限框（`mic=real` 用真麦克风，`mic=denied` 模拟浏览器拒绝）。转写接口在演示后端里照后端的顺序先查开关、类型（只收 WAV，stoa-backend#542）、2 MiB、空录音和 WAV 头里的时长，等 1.2 秒后答一句固定的话（按页面语言）；最后收到的那段录音的类型、字节数和秒数记在 `window.__stoaLastVoiceRecording`。`voiceFails=unavailable` 第一次答 503、重试成功；`refused`（502，模型拒收，不可重试）/ `limit` / `unsupported` / `silent` / `tooLong` / `unreadable` / `notAllowed` 一直答对应的错误码。`role=parent` 以演示家长登录，打开 `path=/parent/children/demo-student` 看「允许语音提问」开关；家长改的开关就是学生读到的那个（页面不刷新时）。组件画廊的 Composer 一节也有两个开了语音的提问框。
- 虚拟课堂（#696，`src/dev/preview/classroom.ts`）：`role=teacher` 以演示老师登录（看 `/teacher/requests/demo-help-1` 的「进入课堂」和老师的课堂）；`classroom=unavailable` 让入场接口答 503 `classroom_unavailable`；`classroom=boardFails` 给一个永远加载不出来的白板地址；`mic=denied` 模拟浏览器拒绝麦克风；`teacherRequest=offered` 让 `demo-help-1` 处于已分派、未接单（老师要先按「接单」才有回复框，没接单就发回复时演示后端答 409 `help_request_not_accepted`，#705），`teacherRequest=withdrawn` / `expired` 看求助已撤回 / 已过期的提示。白板是本地的替身页 `src/dev/whiteboard.html`，语音是替身连接器，不连 Daily。学生在 Ask 里请求老师后留在对话里（#705，不再自动进课堂），`TEACHER_JOINS_AFTER_MS`（8 秒）后演示老师接单。按「Ask a teacher」总是先选「文字回答 / 线上课堂」，每种下面写本周还剩几次（#705，stoa-backend#482）。演示学生默认是线上课堂套餐（文字 2/2、课堂 1/2）；`helpPlan=teacherSupported` 看只有文字回答的学生（课堂锁住，写「线上课堂选项可用」），`helpPlan=classroomUsedUp` 看本周课堂已用完。选了课堂、演示老师接单后，求助卡片上出现「进入课堂」；点了先看麦克风说明再进课堂（白板、语音替身同上）：`micPermission=granted` 直接进，`prompt`（默认是浏览器真实状态）先说明再按「继续」，`denied` 说明怎么在浏览器设置里打开，可以「不开麦进入」。学生端文案不写「套餐 / plan」和价格（卡片 007 冻结，`familyCopyHasNoPrice` 守着），只说「线上课堂选项」。老师那边加 `helpMode=classroom` 看课堂方式的 `demo-help-1`：接单后主按钮是「进入课堂」、没有回复框，页面里有「线上课堂」一节和唯一的「标记为已解决」；不加时是文字回答：接单后是回复框，下面一个「标记为已解决」。没有「Start review」，也没有结案备注框。
- 老师的接单状态（#768）：`role=teacher&path=/teacher/availability`，页面最上方是「接单状态」卡片和唯一的切换按钮。演示老师默认可接单；`teacherDispatch=paused` 看因漏接被后端暂停的老师（从铃铛 `teacher_dispatch_paused` 点进来看到的样子），`teacherDispatch=unset` 看从没设过状态的老师。切换只发 `PATCH { status }`；科目和时段表单只发 `{ subjects, weeklyAvailability }`，演示后端照后端规则沿用原状态，从没设过的老师第一次保存即为可接单。状态只在本标签页内保留。
- 没有科目的求助（#745，stoa-backend#637）：`role=teacher&path=/teacher/requests/demo-help-1&helpSubject=none` 让演示后端在求助详情里给 `subject: null`，标题下那行只写年级，不出现「null」或原始 id。
- `answerFails=once`：练习页判题（#733）：每道题第一次按「Antwort prüfen」时演示后端答 503（「Deine Antwort konnte nicht geprüft werden」），第二次照常判分；两次都等 1 秒再答，可以在等待中再点、改选，看答案是否锁住、判定是否落在交出去的那个答案旁。
- `fresh=1`：清掉演示后端在本标签页里记住的状态（已完成课时、点亮与确认、Ask 里新建的对话和发出的消息，见下文「演示后端的状态」），回到 #116 的开场状态。

页面里一旦移动过，地址栏就始终写回 `path`；登出后写回 `signedIn=0`，在页面里改过语言后写回 `lang`。所以刷新总是回到离开时的那一页、那个登录状态和语言。

| surface | 路由 | 状态 |
| --- | --- | --- |
| `login` | `/login` | 可看 |
| `map` / `map-nebula` / `map-star` | `/map/math`、`/map/math/geometry`、`/map/math/geometry/demo-sine-cosine` | 可看；生产星图（#747）：全景是数学四个星团、团名常显、没有星名；`map-nebula` / `map-star` 是放大到「几何」星团 / 演示知识点，照旧出星名和星卡片（#134 的无级缩放）；星团里的星按章节排成横条，第 1 章在最上面，每条从星团左边起、沿路线从左往右；演示知识点的星卡片「Continue」进入章节。在全景里点星团（或 Tab 到星团名按 Enter）进它的路线场景。金圈即约定（#787）：全景上宽屏鼠标停在星团上，它围上一圈醒目的金圈（加粗、发光、轻微呼吸；减弱动效下不呼吸、不淡入淡出），离团名远的一侧出现「Lernroute öffnen」标签，光标换成金色路线光标；不在星团上没有金圈；放大离开全景后金圈淡出，光标照旧是抓手；缩回全景金圈回来。触屏上全景每个星团常驻一圈淡金圈和「Lernroute」小标签，放大后淡出。首次落点（#769）的光圈在时金圈让位。截悬停的样子用 `hoverCluster=geometry` |
| `map-cluster` | `/map/math/cluster/geometry` | 可看：「几何」星团的路线场景（#747），盖在星图上淡入；像地铁图：默认只画从左到右的主线和每颗支线星的一条线（从它最右边的团内前置来），支线沿前置所在的车道平行延伸，左边一列是通往其他星团的入口（每个外团一枚，写总星数，默认没有虚线）；悬停、聚焦或选中一颗星才画出它的全部前置、到所需入口的虚线和它解锁的星，其余变暗；路线分成几个章节（`src/features/starmap/route/chapters.ts` 的表，像多邻国的单元）：每段列上方有章节头（编号、名字、「3 / 7 lit」），主线上有刻度分隔；鼠标移到某章那段主线或章节头（触屏点章节头，再点或点别处取消；键盘聚焦章节头也一样），只亮这一章还没点亮的星和它们之间的线，其余变暗，选中一颗星时以星为准；星卡片上写「Chapter 2 · Triangles」；打开时滚到推荐点——演示知识点，它的卡片「Continue」进入真实的演示章节。「Back to the star map」淡出、回到星图（从星图点进来时回到离开时的视角，直接打开时回到全景）。减弱动效下不淡入淡出。截图等 `[data-cluster-route]` |
| `guide-map` | `/map/math` | 可看：Murmi 引导的第一段「Star map and learning route」（#787，`guide=fresh`；界面自带演示后端重置和「关于你」已按「Later」）。每个学生都是第一次用星团地图，所以新生和老用户第一次到全景时这一段都自己开始一次（首次的「关于你」、在学哪科等先出），就在推荐星所在的星团（「几何」）旁，顶替星团提示。十步：金圈 = 学习路线 → 放大 → 自由探索 → 缩回全景 → 打开学习路线 → 主线 → 支线 → 章节 → 来自别的星团的入口 → 回到星图。**从不按时间自己往下走**：每一步等学生做了那件事（放大、点星、缩回、点星团、滚动路线、点支线星、点章节头、点入口、按返回）或按「Next」；「Back」回上一步，「Skip」结束这一段；「打开学习路线」「回到星图」两步按「Next」就替学生做这件事。气泡不盖住它指着的控件，手机宽度（<560px）停靠在边上；减弱动效下手势是静止图标；同一时间只有一个 Murmi，复习提醒、缩放提示和首次落点都让开。不论走完、Skip 还是中途点开星团，星团提示都记作已看过。一段走完问要不要接着下一段（见 `guide-ask`），Skip 或「Not now」之后说一次去哪里接着看（`guide-later`）。进度按账号记在 localStorage（`stoa.guide.<id>`）。左下角星星（帮助）的菜单顶上列出各段：「Continue where I left off」、五段都有「Start」或已走完的「Replay」。截图等 `[data-guide-bubble] [data-shown]`，`data-guide-bubble` 的值是当前一步（如 `map.ring`） |
| `map-cluster-hint` | `/map/math` | 可看：星团提示的兜底（#747，`guide=toured`：引导已开始、星团提示还没看过的账号；界面自带演示后端重置和「关于你」已按「Later」）：Murmi 站在推荐星所在的星团（「几何」）旁边，说「Your stars are in clusters」，并讲清约定（#787）：星团外的金圈 = 点它打开这个星团的学习路线，放大是自由探索星星，缩小回来（放大离开全景时这条提示让开、不算收起，缩回全景再出现）；有首次落点的新生（见 `map-newcomer`）不出这条提示，落点气泡顶替它（#769）。✕、「Got it」、Esc 或第一次打开星团就收起，每个账号只出一次（localStorage，按账号）；语言、「关于你」、在学哪科、首次落点、点亮时刻和首次揭示都在先，它们在时不出。截图等 `[data-cluster-hint] [data-shown]` |
| `guide-route` | `/map/math/cluster/geometry` | 可看：引导第一段的路线部分（#787，`guideStage=map.main`），在「几何」的路线场景上：主线（带左右滑动的手势动画，滚动路线就往下走）、一条支线、章节头、来自别的星团的入口、「Back to the star map」；路线上没有的元素那一步就跳过。每步一圈高亮，必要时先把元素滚进视野；气泡不盖住被指的元素、顶部的返回和标题区、星卡片和 Ask 输入栏。场景头部的「How to read this map」随时从这里重看。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-route-numbers` | `/map/math/cluster/numbers` | 可看：同上，换成报告里的「Numbers and operations」（#787） |
| `guide-practise` | `/map/math` | 可看：引导第二段「Practising in a route」（#787，`guideStage=practise`），从星图开始：打开学习路线 → 点一颗星 → 星卡片 → 「Practise」→ 点亮的星就是进度 → 回到星图。引导只指着「Practise」，不替学生按；学生自己按了就进练习，这一段算走完。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-practise-route` | `/map/math/cluster/geometry` | 可看：同上，直接从路线场景上的「Pick a star」一步开始（`guideStage=practise.star`） |
| `guide-ask` | `/map/math` | 可看：一段走完后 Murmi 在左下角星星旁问「Continue with the next part?」，写出下一段的名字，「Yes」接着开始，「Not now」或 ✕ 之后说去哪里接着看；星星轻轻闪一下（减弱动效下不闪）。截图等 `[data-guide-talk-bubble] [data-shown]` |
| `guide-later` | `/map/math` | 可看：「Come back any time」：可以随时从左下角的星星接着看，「OK」收起。第五段走完时说的是引导走完了（见 `guide-done`）。截图等 `[data-guide-talk-bubble] [data-shown]` |
| `guide-ask-stage` | `/map/math` | 可看：引导第三段「Asking」（#787，`guideStage=ask`），在星图底部 Ask 的输入栏上：输入框 → 麦克风（设备没有麦克风按钮时这一步跳过，Linux 等）→「+」→「+」打开的菜单（照片、文件）。每一步等学生自己点了那个控件（在输入框里点或打字、按麦克风、打开「+」）或按「Next」，**从不按时间往下走**；Murmi 只指，不替学生发问题、不录音、不要麦克风权限、不打开选文件的窗口。Ask 升起时指的是升起面板里的同一个控件。整页一层（`data-guide-layer`）画一圈高亮，气泡不盖住它，手机宽度（<560px）停靠在底部。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-ask-add` | `/map/math` | 可看：同上，从「+」一步开始（`guideStage=ask.add`） |
| `guide-teacher` | `/map/math` | 可看：引导第四段「A teacher and the classroom」（#787，`guideStage=classroom`）。屏幕上没有回答时，「Ask a teacher」是 Murmi 气泡里的一张静态小图（`data-guide-figure="teacher"`，不是按钮，不编造回答）；下一步讲两种方式：文字回答、在线课堂（同样是小图）；再下一步「Next」打开演示课堂（`/classroom/demo`），引导在课堂里接着走：聊天（写一句，演示老师的回答出来就往下走）→ 白板（画一笔）→ 离开（「Next」或课堂自己的离开按钮回到星图），回到星图后问要不要接着第五段。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-teacher-answer` | `/ask/<演示求助对话>` | 可看：同上，屏幕上有回答时，Murmi 圈出回答下面真的「Ask a teacher」（`guideStage=classroom.teacher`） |
| `guide-classroom-chat` | `/classroom/demo` | 可看：第四段在演示课堂里的聊天一步（`guideStage=classroom.chat`）。手机的分页布局下，Murmi 先说点哪个标签（「Chat」），换过去才圈出输入框。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-classroom-board` | `/classroom/demo` | 可看：第四段的白板一步（`guideStage=classroom.board`） |
| `guide-advanced` | `/map/math` | 可看：引导第五段「Whiteboard and reviews」（#787，`guideStage=advanced`，`demo=review-due`）：先在星图上指右下角的复习提醒（有到期复习时圈出它，没有时是气泡里的小图），再指错题会在复习里回来（小图），然后「Next」进演示课堂：笔和颜色 → 橡皮 → 清空 → 拍一道题的照片 → 在照片上标出来；每一步等课堂告诉引导学生做了那件事（画一笔、擦、清空、放照片、在照片上画）或按「Next」。走完在课堂里说引导走完了（`guide-done`）。从课堂里开始这一段时跳过星图上的三步。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-advanced-mistakes` | `/map/math` | 可看：同上，错题一步（`guideStage=advanced.mistakes`） |
| `guide-advanced-pen` | `/classroom/demo` | 可看：第五段在演示课堂里的笔和颜色一步（`guideStage=advanced.pen`） |
| `guide-advanced-photo` | `/classroom/demo` | 可看：第五段的照片一步（`guideStage=advanced.photo`） |
| `guide-done` | `/classroom/demo` | 可看：第五段走完时 Murmi 在课堂页面左下角说引导走完了（`guideTalk=done`），「OK」收起。在课堂里 Skip 或「Not now」之后的「Come back any time」也在这个位置，说回到星图左下角的星星接着看。截图等 `[data-guide-talk-bubble] [data-shown]` |
| `map-cluster-star` | `/map/math/cluster/numbers?star=brueche-brueche-kuerzen-addieren-und-subtrahieren` | 可看：「数与运算」的路线场景，按 `?star=` 打开在那颗星上、卡片开着（从别的星团的入口过来就是这样）。截图等 `[data-route-card]` |
| `map-focus-optics` / `map-focus-star` | `/map/physics`（键盘聚焦「Light, sound and modern physics」星团）、`/map/math/geometry`（聚焦演示知识点） | 可看：聚焦时点亮的连线（#121） |
| `map-optics` / `map-refraction` | `/map/physics/physics-waves`、`/map/physics/physics-waves/demo-refraction` | 可看：跨学科前置（#121）；「Refraction」在知识库的「Schall und Licht」里、排在光的传播之后，所以在物理的「Light, sound and modern physics」星团 |
| `map-physics` / `map-german` / `map-english` | `/map/physics`、`/map/german`、`/map/english` | 可看：别的知识库学科的全景（#747）：物理三团、德语四团、英语四团，团名常显 |
| `map-cluster-physics` / `map-cluster-german` / `map-cluster-english` | `/map/physics/cluster/physics-mechanics`、`/map/german/cluster/german-sentences`、`/map/english/cluster/english-me` | 可看：别的学科各一个路线场景（#747）：「Mechanics and heat」按前置算出主线和支线；「Sentences and spelling」「Me and my day」是按 topic 排成的一条主线（映射表里的人工主线），每个 topic 一章。其他星团把路径里的星团 id 换掉即可，id 见 `src/features/starmap/route/clusters.ts`。截图等 `[data-cluster-route]` |
| `chapter` | `/chapter/demo-sine-cosine` | 可看：3 个核心课时加 1 个拓展练习集，开场时第 1 课已完成 |
| `lesson` | `/chapter/demo-sine-cosine/demo-sine-cosine--rechnen--1` | 可看：7 道题（单选 ×2、填空、排序、选项是图的单选、多选 ×2），能答错、重试、答对、完成课时；第 1 题带题干图（图上「Hypotenuse」随界面语言变），第 5 题三个选项都是图（#504）；第 6、7 题是 stoa-backend#593 的两道多选样题（#743）：第 6 题点题干图里的点（热区，和下面的字母选项同步选中），第 7 题是文字多选；演示后端按集合判题，回执带 `correctOptions`，空集、重复、越界或非整数答 422 `practice_answer_invalid` |
| `lesson-grid` | `/chapter/demo-sine-cosine/demo-grid-drawing` | 可看：在坐标格上作图（#744），stoa-backend#594 的三道样题单独成一个演示课时（不计入章节的课时数）：描点、画面积为 12 的长方形、画旋转后的像。点格点落点（吸附到格点，按 `grid.labels` 先后命名），连线段、围多边形，撤销、逐项删除、清空，键盘可移动光标作图；后端渲染的题干图在作图题上不画（格子本身就是题干图）。演示后端按后端的检查判题（任意面积为 12 的长方形都对，像的顶点顺序不限），不是作图结果的答 422 `practice_answer_invalid`，回执带 `standardDrawing`。复习（`makeReviewDue`）多一张旋转题的卡片，答对后在旁边给出标准作图。截图等 `[data-grid-drawing]` |
| `skill` | `/chapter/demo-sine-cosine?skill=demo-sine-cosine--rechnen` | 可看：一颗分两个 Stufe 的小星（#501），当前该做的那组高亮 |
| `skill-extension` | `/chapter/demo-sine-cosine?skill=demo-sine-cosine--begruenden` | 可看：拓展小星，带「先完成本星前面的阶段」和「先点亮：X」提示，练习照样能进 |
| `ask` / `ask-conversation` | `/ask`、`/ask/demo-ask-sine` | 可看；桌面为侧栏，手机为全屏 sheet；`demo-ask-sine` 带一位进行中的老师；能发消息（答复为固定文字）、请老师 |
| `ask-find-star` | `/ask/demo-ask-light` | 可看：找星（#487）。物理对话里最后一条回答带目标知识点（数学的演示知识点），回答下有一张「在星图上看路径」卡片；点了收起 Ask、星图飞到那颗星并打开星卡。在任何对话里发一句带 `#star` 的问题，演示后端的回答就带上物理的「折射」（`DEMO_FIND_STAR`，另一个星系），流式与重新读取都能看到卡片；问题里有 sine / Sinus / sinus / seno（整词）时，回答带数学的演示知识点（`demoTargetFor`，#586「找我自己的星」的示例说法靠它） |
| `ask-sections` | `/ask/demo-ask-fractions` | 可看：回答分板块（#506）——步骤各带「这一步没懂」、答案直接显示，答案下面是两条常见错误（#683，一条带错因类别、一条不带，类别不显示），提示与类似练习逐条点开，知识点为标签；回答建议找老师，下面的「找老师」是醒目版并带本周剩余次数（不建议时是一行低调的按钮，见 `demo-ask-light`）。快捷回复（#682）：这条回答下、「找老师」上面有三个快捷回复按钮，点一个就当作学生打了这句话发出去（普通追问，不带引用），发送中按钮不能再点。在任何对话里打字发问，演示后端的答复带两条快捷回复（「Can you say that more simply?」「Give me an example」）；点其中一条，答复换成一条（「One more example, please」）；再点它，答复不带快捷回复，按钮不留空位（`demoQuickRepliesFor`）。只有最新一条回答下有按钮 |
| `me` | `/me` | 可看 |
| `account-menu` | `/me` 并自动打开头像菜单 | 可看，能退出（回到登录页） |
| `about-you` | `/`（选中学年级后 → `/map/math/trigonometry`） | 可看：首次落点之前的「关于你」（#591，见上文 `newcomer=1`）。年级下拉获焦，在修科目预先勾上；Esc 等于「Later」；不选年级就按「Done」，年级下面说缺什么并读出；截图等 `[data-about-you] [data-shown]` |
| `map-newcomer` | `/` → `/map/math` → 点星团 → `/map/math/cluster/numbers?star=numbers-1` | 可看：新生首次落点（「关于你」已按「Later」，`aboutYou=later`；`guide=fresh`）。先是 Murmi 引导的第一段（#787，见 `guide-map`），走完、Skip 或中途点开星团、再按「OK」之后才是落点。没有点亮、没有进行中：星图换成星团后，落点不是飞进星云，而是停在所选学科的全景上（#769），Murmi 站在推荐星所在的星团旁边：「Start in this cluster」，说第一颗星「Integers」在这里、点这个星团打开它的学习路线，另有「Look around first」（本标签页内不再出）。这一个气泡顶替了给新生的星团提示，不会接连出两个。学生自己点这个星团：路线场景打开、停在推荐星上，星卡片打开，Murmi 站在那颗星下面（星在路线下半部时站在上面），小箭头指着星：「Start here: Integers」，说路线从左到右、点卡片上的「Start practising」开始，另有「Find my own star」（#586）和「Got it」。落点期间点别的星团照常打开那个星团，落点结束。起点「Integers」是占位星，没有章节。进路线不再自己出导览（#787）；路线的读法在引导第一段里，场景头部的「How to read this map」随时重看。「Back to the star map」回到全景（不会再落一次，星团提示也不再出，之后缩放提示 #756 可以出）。截图等 `[data-cluster-landing] [data-shown]` |
| `onboarding` | `/activate?token=demo-invitation` → … → `/map/math` → `/map/math/cluster/numbers?star=numbers-1` → `/chapter/demo-sine-cosine/…` | 可看：首次登录一路走完（#769 起落点是全景，Murmi 站在「Integers」所在的星团旁边；点这个星团进场景，「Find my own star」在场景里，见 `map-newcomer`）。激活邀请、登录、「关于你」（#591，见上文 `newcomer=1`；选中学年级则直接落到演示知识点，下面这段「找我自己的星」改用「Later」跳过后再走）、（跳过且修多科时）回答在学哪科、落到「Integers」，然后（#586）：点「Find my own star」→ 气泡收起，底部 Ask 输入框获焦、高亮一次（减弱动效下只淡入淡出），上方出现按科目给的 2–3 条示例说法（数学三条），Esc、打字或打开 Ask 都会收起示例 → 点「We're doing sine and cosine at school」（各语言同一条）→ Ask 打开、作为新对话发出 （Ask 自己的首次导览 #677 已撤下：麦克风、「+」和「Ask a teacher」现在由 Murmi 引导的第三、四段讲，见 `guide-ask-stage`、`guide-teacher`）→ 回答带演示知识点的卡片 → 点「See the way on the star map」→ 路径与 Murmi 的建议（找星 #489，未改）→「Learn Sine and cosine right away」进章节 → 开始第一课。示例发起的那段对话也算学生问过 Ask，所以走过这一步之后练习页**不会**出现第 3 步提示；第 3 步单独看 `lesson-first` |
| `lesson-first` | `/chapter/demo-sine-cosine/demo-sine-cosine--seiten--1` | 可看：第一次进练习、还没问过 Ask 的学生（#586）。Murmi 指向 Ask：「Stuck? Ask me here.」并说可以拍草稿或作业题发来；窄屏在底部输入框上方，输入框高亮一次。宽屏上 Ask 面板一进来就开着，这时 Ask 自己的首次导览（#677）先来、提示让路：导览在麦克风和「+」两步时提示不出现，过了这两步（或 Skip / Esc 之后）提示才出现在右侧面板里、输入框正上方，而且只说「Stuck? Ask me here.」，不再重复拍照那句，也不再高亮「+」；本标签页内导览开始过，提示都不再说拍照。非模态、不抢焦点，`aria-live` 读出同样的话；「Got it」或 Esc 收起，本标签页内不再出现；测验中不出现。截图等 `[data-stage-ask-tip]` |
| `lighting` | `/map/math/geometry/demo-sine-cosine` | 可看：打开前把演示知识点的课时全部记为完成、点亮尚未确认；打开这颗星的地址，落在它所在星云的整团视野（地址换成星云的，#140），在这颗星上播放一次点亮动画（#51）；截图等动画结束（`data-lighting="done"`）后再拍 |

演示知识点按知识库的形状组织（#501，stoa-backend#127）：三颗小星是题型 `demo-sine-cosine--<题型>`，练习集 id 是 `<小星>--<阶段>`；「Begründen und Beweisen」是拓展小星，做完只点亮它自己，星只按三个核心课时点亮。演示后端也答 `GET /practice/knowledge-map`（按页面的 `points`；`view=skeleton` 时不带小星）和 `GET /practice/knowledge-map/stars`（#503，一颗星和它周边的星，带小星与练习集），章节和小星页从后者读小星的点亮、提示和练习集归属。星图也读这两个接口，经生产的数据源（见下文「星团」）。

### 星团（#747）

预览里的星图走生产那一条路：`PreviewLighting` 默认不再提供自己的星图数据源，应用自己的 `KnowledgeMapSourceProvider` / `readModelSource.tsx` 读演示后端的 `GET /practice/knowledge-map`，由 `placed()` 的 `layoutClusteredSky` 聚成星团，`StarMapRoute` 的 `onOpenCluster` 在全景点星团时进路线场景 `/map/:subjectId/cluster/:clusterId`。没有预览专用的开关或跳转改写。

演示后端的天空（`lighting.tsx` 的 `demoFollowedSky`）里，数学、物理换成真实知识库，德语、英语从知识库加进来（`src/dev/demo/clusters/knowledgeBase.ts`，从后端 `knowledge_base_stars.json` 生成、不手改；数学、物理、英语源自 cn-math-taxonomy，CC BY-NC 4.0，德语为 STOA 自写；`withKnowledgeBase`），按 `src/features/starmap/route/clusters.ts` 的映射表聚成星团：数学「数与运算」「几何」「方程与代数」「数据与概率」四团，物理三团，德语四团，英语四团；四科都算在修，学习状态是造的（每团沿路线点亮前几颗，下一颗进行中、是该科第一团时为推荐，每第六颗点亮的星有到期复习卡）。各科星团按映射表的顺序排（`clustersOf` 和星空的星团列表都按表，不看后端的 topic 顺序），预览和生产一样；演示数据的星云保持后端的 topic 顺序。演示知识点「Sine and cosine」放进知识库的 `geometrie`（排在「Trigonometrie」之后），是数学的推荐，所以「几何」的路线场景打开在它上面，「Continue」进真实的演示章节。其他知识库星没有演示章节，它们的「开始练习」进章节路由后显示章节的「找不到」状态。物理的「Refraction」（演示天空里需要演示知识点的那颗）放进知识库的 `physik-optik-akustik`，排在光的传播之后，仍只差演示知识点这一个前置。化学仍是演示天空，未在修，每个 topic 各成一团（映射表里没有）。

`newcomer=1`（含 `map-newcomer`、`onboarding`）和 `longNames=1` 仍由 `PreviewLighting` 提供星团以前的演示天空（`readDemoStarMap`）；`newcomer=1` 的天空再按生产的方式排成星团（`layoutClusteredSky`，每颗星带上章节），所以首次落点停在全景、Murmi 站在星团旁边（#769），点星团进的是星团场景；`longNames=1` 的不排，星图引擎的全景规则和点星团进场景对它同样生效，只是每个演示 topic 各是一团。星图走生产数据源时 `demo` 为假，所以不显示 Demo 横幅。

## 拦截：怎么做到零后端请求

应用访问后端只有三条路：共用的 axios 实例 `httpClient`、`fetch`（Ask 答复流、统计、角色切换器的会话检查）、WebSocket（实时通知）。`src/dev/preview/interception.ts` 在应用模块加载**之前**把三条路都接管：

- **axios**：给 `httpClient` 换一个 adapter，按 `handlers.ts` 的路由表答以演示数据。`httpClient` 自己的拦截器（令牌、`Accept-Language`、错误映射）照常运行，页面拿到的响应与错误形态和生产一致。
- **fetch**：发往 API 源、开发服务器 `/api` 代理会转发的任何路径（代理按裸前缀匹配：`/api`、`/api?x=1`、`/apiauth/me` 都会被转发，所以都在这里作答并记入 `unanswered`；#126 审计 F2，`tests/component/designPreviewInterception.test.ts` 锁住，并核对 `vite.config.ts` 的代理键就是 `DEV_PROXY_PREFIX`）或任何其他源的请求就地作答（答复流按 SSE 格式返回），只有开发服务器自身的文件放行。
- **WebSocket**：除了 Vite 热更新，一律给一个永远不连接的假套接字。

运行时配置的 API 源登记为 `https://api.design-preview.invalid`（`.invalid` 是保留域名，无法解析）。万一有请求绕过以上三处，它只会在 DNS 失败，并以这个名字出现在网络日志里，到不了任何服务器。

没有演示答复的请求一律答 404，记进 `window.__stoaPreview.unanswered`，不写控制台；页面显示自己的错误态。`window.__stoaPreview.answered` 是已作答的请求清单。

**为什么不用 MSW 浏览器 worker**：worker 要求 `public/mockServiceWorker.js`，而 `public/` 整个会被复制进 `dist`，这条路天然靠近生产包（#125 之前 `package.json` 的 `msw.workerDirectory` 让本地 `npm ci` 的 postinstall 生成这个文件，于是混进本地 `dist`；该字段已删，见「不进生产包」第 2 项）；worker 还要异步注册，首屏请求可能抢在它前面发出。adapter 加 fetch 垫片只存在于预览入口的模块图里，同步装好，构建产物里没有它的位置。`src/mocks/handlers` 仍只给 vitest 用：它覆盖的路由少、形状偏旧（例如 `/me`），复用它反而要先改它。

**存储隔离**：预览与 `npm run dev` 的真实应用同源。`storage.ts` 把 `localStorage` / `sessionStorage` 换成内存实现，每次加载都从同一状态开始：真实应用留下的令牌或「上次学科」影响不到预览，预览的假登录也不会留下令牌被真实应用发往后端；同一界面的两次截图只差被比较的改动。唯一的例外是演示后端自己的状态（#51），它留在本标签页里，见「演示后端的状态」。

**另外两个开发页也走同一层**（#135，#126 审计 F6）：星图台架 `src/dev/starmap.html`（`starmapBench.tsx`）和组件画廊 `src/dev/components.html`（`gallery.tsx`）同样做假登录。它们的 `start()` 第一步是 `await takePageOffline()`（`src/dev/preview/offline.ts`）：先 `isolateStorage()`，再动态 import 拦截层与运行时配置，把 API 源登记为 `API_ORIGIN` 并 `installInterception()`；之后才动态 import 任何 `@/` 应用模块（静态 import 的只有 React、react-router、TanStack Query、lucide 这些库）。所以真实存储里的令牌读不到也不会被改，请求由预览的演示答复作答或安静 404，不会发往 `localhost:8000` 或任何其他源。`tests/component/devPagesOffline.test.tsx` 锁住：两个入口的应用模块首次求值时存储已隔离、拦截已装好；预置在真实 `localStorage` / `sessionStorage` 的令牌不被读、不被改；`httpClient`、`fetch`、WebSocket 都到不了底层网络。台架的生产构建（`npm run bench:build`）照样带这层，计帧脚本不受影响。

**假登录**：入口直接把演示学生写进 `useAuthStore`（令牌只在内存里），再由真实的 `AuthBootstrap` 读 `/auth/me`，与登录后的路径一致。

## 截图

无级缩放（#134）的连续帧另用 `node scripts/design-preview-zoom-frames.mjs --base <开发服务器> --label <集>`，见 `starmap-demo.md`「无级缩放」。

开发服务器运行时：

```bash
npm run design-preview:capture -- --base http://127.0.0.1:5173 --label before
# 改代码
npm run design-preview:capture -- --base http://127.0.0.1:5173 --label after
```

然后打开 `/src/dev/preview-compare.html?mode=shots&before=before&after=after`。

- 输出：`.codex-screenshots/design-preview/<label>/<surface>__<desktop|phone|narrow>__<points>.png`，Git 忽略；`index.json` 记录每一组。
- 视口：`desktop` 1440×900、`phone` 390×844、`narrow` 375×812；手机两档开启触屏与移动端模拟，`deviceScaleFactor` 为 1。
- 显示星图的界面拍 10 / 1000 / 2000 三档，其余只拍一档。
- 可选：`--surfaces map,lesson`、`--points 1000`、`--viewports phone`、`--lang de`、`--long-names`（`index.json` 会记录）。
- 对照页只取与所请求完全相同的星数档；缺那一档时明确写出「No 2000-star screenshot … (taken: 1000 stars)」，不拿别的档顶替。实时模式有「Long names」开关。
- 脚本同时监听页面的每个请求与 WebSocket：发往开发服务器以外（或其 `/api` 代理，同样按裸前缀判断）的请求会列出，并使脚本以 1 退出；无演示答复的请求、控制台错误与警告也会列出。

界面清单由页面自己报告（`window.__stoaPreviewSurfaces`，来自 `surfaces.ts`），脚本不另存一份。

## 不进生产包

两道互相独立的防线，任一道都能单独拦下。

**构建期守卫**（#126 审计 F1 之后加的，最硬的一道）：`vite.config.ts` 里的插件 `devOnlyCodeStaysOut`（名字 `stoa:dev-only-code-stays-out`）。生产构建结束时检查 Rollup 模块图里的每个模块 id（去掉 `?raw` 之类的查询）和每个产出资源的来源文件，只要有一个在 `src/dev/` 或 `src/mocks/` 下，构建直接失败，报错列出文件。它不管代码是怎么进来的——根绝对路径、`import.meta.glob`、`new URL(…, import.meta.url)`、`?url` / `?raw`、新加的别名都一样。`apply: 'build'`，所以开发服务器（本来就要伺服 `src/dev/`）不受影响；vitest 用的是自己的 `vitest.config.ts`，也不受影响；星图台架 `vite.bench.config.ts` 构建的就是 `src/dev/starmap.html`，按名字把这个插件去掉，全仓只有那一处。`npm run build` 与部署工作流用的都是 `vite.config.ts`，所以 push 到 `main` 的门禁本身就会被它拦下。Worker（`new Worker(new URL(…, import.meta.url))`）在 Vite 里是单独的子构建，只跑 `worker.plugins`、不经过顶层 `plugins`，所以守卫也挂在 `worker.plugins` 上（PR #126 复核 N1：之前 Worker 投毒能让构建通过）。

**`tests/component/designPreviewExcluded.test.ts`**（在 `npm test` 里；没放进 `test:release`，因为那条脚本被 `scripts/verify-release.mjs` 逐字锁定）：

1. 从 `src/main.tsx` 走完整个模块图，`src/dev/` 与 `src/mocks/` 下的文件一个都不能出现。跟随 Vite 收文件的每一种方式：静态 import、re-export、字面量 `import()`、`@/` / 相对 / 根绝对（`/src/...`，按项目根解析）说明符、`import.meta.glob`（字符串或数组模式，按导入文件解析后用 `fs.globSync` 展开；`!` 排除模式忽略，只会多算不会少算）、`new URL('…', import.meta.url)`。读不出来的一律抛错而不是放过：非字面量的 `import()` / glob / `new URL`、既不是文件也不是 `node_modules` 里已装包的说明符（未知别名、`virtual:`、URL）、不存在的路径。另有阳性对照（在临时文件里依次写入审计的两种投毒、数组 glob、`?raw`、`new URL`，断言都走到 `src/dev/` / `src/mocks/`，五种读不出来的写法都抛错）和阴性对照（走到 `App.tsx`、`AppRoutes.tsx` 等 200 个以上的模块）。
2. 生产构建到临时目录（约 3 秒，上面的构建期守卫在这一步生效）：只允许 `index.html` 一个 HTML，任何 JS 包里不得出现预览独有的标记（`stoa.design-preview.v1`、`api.design-preview.invalid`、`__stoaPreview`）；阴性对照确认包里有 `stoa.web.runtime-config.v1`。产物的文件集只能是 `index.html`、`assets/**` 与 `git ls-files public` 列出的文件（#126 审计 F7）：Vite 把 `public/` 整个复制进产物，不管有没有入库，所以本地 `public/` 里任何未入库的文件都会让这一项变红并列出文件名；阴性对照确认已入库的 `public` 文件（`_redirects` 等）都在产物里。仓里没有任何代码用 MSW 浏览器 worker（vitest 用 `msw/node`），`package.json` 已不再有 `msw.workerDirectory`，本地 `npm ci` 不会再生成 `public/mockServiceWorker.js`（#125）；旧工作区里留下的这个文件要手动删掉，否则这一项会红。投毒验证：往 `public/` 放一个未入库的 `poison-125.txt`，这一项变红并列出 `poison-125.txt`；删掉后恢复绿。

投毒验证：在 `src/main.tsx` 的 `loadApplication` 里加一行 `void import('./dev/preview/main')`，两项都变红（模块图列出 `src/dev/preview/*` 七个文件；构建产物 `main-*.js` 带上三个标记）。#126 审计之后又在 `src/App.tsx`（或 barrel）里投毒六种，测试与单独的 `npm run build` 结果如下：

| 投毒 | 模块图 | 生产构建 |
| --- | --- | --- |
| `import { PreviewChrome } from '/src/dev/preview/PreviewChrome'` | 红，列出 10 个 `src/dev/` 文件 | 失败：`The production build takes in dev-only code: src/dev/preview/PreviewChrome.tsx` |
| `import.meta.glob('./dev/preview/PreviewChrome.tsx', { eager: true })` | 红，同上 | 失败，同上 |
| `import './dev/preview/PreviewChrome'` | 红 | 失败 |
| `src/components/base/index.ts` 里 `export * from '@/dev/preview/PreviewChrome'` | 红 | 失败 |
| `import('./dev/preview/' + 'PreviewChrome')` | 红：`has an import() this walk cannot follow` | 通过（Vite 不打包运行时拼出的路径，代码不进包） |
| `new URL('./dev/demo/sky/demo-sky.json', import.meta.url)` | 红 | 失败：`The production build emits dev-only files: src/dev/demo/sky/demo-sky.json` |

前两种在审计时（`871ec24`）测试全绿、代码进了 `assets/App-*.js`。

**演示天空也不进生产包**（#131）。第 2 项同时在 JS 包里搜演示天空的标记：演示知识点 id `demo-sine-cosine`、桥接星 id `demo-refraction`、演示知识点四语名称（Sine and cosine 等）、只在 `demo-sky.json` 里的占位星技能名 `Ordering integers`，以及演示专用文案的四语版本（Demo 横幅「Demo · Sample content and progress」、占位星说明「Placeholder star · demo content, no chapter.」、长星云名）。标记从 `src/dev/demo/sky` 本身取，另有一项断言它们确实出现在 `demo-sky.json` / 文案里，不会悄悄失效；阴性对照是空星图标题「Your star map is on its way」必须在包里。投毒两次：`useStarMap` 重新 import `demoStarMap` → 模块图列出 `src/dev/demo/sky/` 三个文件、`PlanetScreen-*.js` 带上 7 个标记；把 `demo` 文案放回 `en/starmap.json` → `index-*.js` 带上三条英文文案。

`vite.config.ts` 只以 `index.html` 为构建入口，`src/dev/*.html` 本来就不会被构建；以上测试与构建期守卫锁住的是「应用不会把它带进来」。

## 演示数据

数据来自 #116 的演示数据集 `src/dev/demo/data`（契约见其 `index.ts`）。`src/dev/preview/demoSource.ts` 是 handlers 读它的唯一入口：按当前语言取 `demoDataFor(language)`，并记住本页已完成的课时。`handlers.ts` 的练习接口直接用 #116 的 `checkDemoAnswer`（判题）、`demoHint`（提示）、`demoLessonResult`（完成课时）、`demoRoadmap(completed)`（章节进度），老师求助用 `demoTeacherHelpRequests` / `demoTeacherAvailability`。

**星图的数据源接缝**（#131，由 #51 的覆盖接缝泛化而来）：`src/features/starmap/starMapSource.ts` 的 `StarMapSourceContext`，值是 `{ read(request), demo }`。`useStarMap` 只读它，不 import 任何演示数据。生产默认 `emptyStarMapSource`：空天空（没有学科、星云、星）、`demo: false`，正式路由显示空状态（`starmap:emptySky.*`），不显示 Demo 横幅；#48 接读模型时就换掉这个默认。演示天空、生成器和演示专用文案在 `src/dev/demo/sky/`（`demo-sky.json`、`demoSky.ts`、`demoStarMap.ts`、`strings.ts`、`source.tsx`）；`source.tsx` 的 `demoStarMapSource` / `<DemoStarMapSource>` 给台架和测试用，import 它时把 `starmap:demo.*` 文案加进 i18next（这些文案已不在 locale 文件里，所以不进生产包，也不进 `check:untranslated` 的视野）。

完成一个课时后，章节与路线图跟着前进（例如 1/3 → 2/3）。星图也跟着走（#51）：演示后端的天空（默认经生产数据源读取；`newcomer` / `longNames` 时是 `PreviewLighting` 经数据源接缝提供的演示天空）过一遍 `demoStarMapOverride`，把演示知识点的状态换成 #116 的 `demoKnowledgePointState(completed)`；课时全部完成后它点亮，物理里唯一还差它这个前置的 Refraction 变成可开始，推荐标记按后端规则移到下一个（#9 第 8 条）。

### 演示后端的状态（#51）

演示后端记住这些：Ask 里新建的对话、每个问题及其答复（id 用后端按命令推导的 `commandMessageIds`，流事件同一个 id，不会显示两遍）、已完成的课时、演示知识点第一次点亮的时间（完成最后一个课时的那次写入时记下，`litAtSource: observed`）、学生是否已确认这次点亮（stoa-backend#71 的形状）。这些是「服务端」的状态：存在 `demoSource.ts` 里，并镜像到**本标签页真实的** `sessionStorage`（键 `stoa.design-preview.v1.demo-server`，由 `storage.ts` 在模块加载、隔离之前取得，应用本身看不到）。所以：

- 同一标签页刷新：课时仍是完成的，星仍点亮，确认也还在，**不重播**；
- 新标签页、新浏览器上下文（截图脚本每张图都是）或 `?fresh=1`：回到 #116 的开场状态；
- `lighting` 界面每次打开都重新设成「已点亮、未确认」，用来反复看动画。

### 点亮时刻的节奏（#140，第二轮 F1–F3）

- **最亮一刻才变金（F1）**：未庆祝的点亮在星图上先画成「进行中」（星云与星系的点亮数也先不算它），直到动画最亮的一刻（`flare.ts` 的 `FLARE_PEAK_MS`，约 768 ms：600 ms 聚光后，绽放到最满）才换成点亮的金色。做法在接缝上：事件源可选的 `known()`（同步给出未确认的点亮，演示事件源有，生产空源没有）→ `lighting/useLightingStage.ts` 把这些点按「进行中」交给渲染器；覆盖层在峰值调 `onReveal`。覆盖层读的仍是真实地图，所以照样知道它已点亮。渲染代码没改。
- **回到星云这一档播放（F2）**：到达一颗正等着庆祝的星的地址（从章节回星图就是这样），改为停在它所在星云的整团视野：星云所有星在页面控件之间的 90% 区域里（`ZOOM.wholeNebulaFill`），星形 22–28 px（`ZOOM.wholeNebulaGlyph`，比点星云飞到的 28 px 不近、也不远到变成圆点——圆点下「进行中」和「点亮」几乎一样），星云放不下时（手机）把这颗星保持在中间 55%（`ZOOM.wholeNebulaKeep`）。不开星卡片；地址原地换成星云的（replace），之后用户自己决定是否拉近。已确认或从未等待庆祝的星，旧链接照旧开到星层。
- **reduced motion 的静态标签（F3）**：不播动画，星直接变成点亮；星旁出现一枚「<星名> is lit」小标签（文案复用 `starmap:lighting.announce`，四语），停留 `STILL_LABEL_MS`（4 秒）后直接移除，没有淡入淡出。`aria-live` 播报照旧。

### 点亮时刻的细节（#145，第三轮 C11、C14、C6）

- **推荐标记在峰值移动（C11）**：点亮前它是本学科推荐的那颗时，推荐标记留在它身上，到火光最亮一刻与变金同一帧移到地图现在推荐的那颗（其他学科的推荐不动，老师的推荐不动）。「点亮前它是不是推荐」前端推不出来（演示天空按约定推荐演示知识点，不按 #9 第 8 条的规则），所以由事件给：`LitEvent.recommended`（可选；演示事件源对演示知识点给 `true`；stoa-backend#71 还没有这个字段，没有时标记照地图画，等于改前）。实现在 `useLightingStage.ts` 的 `presentHeld(map, held, recommended)`。
- **标签避开边缘标签（C14）**：动画标题和 reduced motion 静态标签默认在星下方；会压住屏幕边缘的星云名（如手机上的「↘ Optics · Physics」）时，依次改放上方、右侧、左侧，再不行沿下方 / 上方横移到不压的位置，都压时取压得最少的一处；已选的一侧只要仍不压就保持，不来回跳。边缘标签的框由渲染器每帧写进 `RenderStats.edgeLabels`，经引擎 `starOnScreen()` 的 `keepClear` 交给覆盖层；放置是纯函数 `lighting/labelPlace.ts`，可调的数在 `semanticZoom.ts` 的 `LIGHTING`（与边缘标签的间隙 6 px、离图层边 8 px、底部给输入框留 48 px）。标签上的 `data-side` 说明放在哪一侧，供截图核对。
- **未播点亮的星起飞前定落点（C6）**：在星图上点（或用键盘打开）一颗正等着庆祝的星，落点直接是它所在星云的整团视野（与 F2 同一个视野），地址是星云的。判断发生在起飞之前：`StarMapView` 的 flight first（#139）先问路由的 `land(next)`（`useLightingStage` 给），再把结果交给引擎和路由，所以飞行从第一帧就朝最终视野去，途中不换方向。已经在这团星云的视野里时不再移动。变金之后再点这颗星，照常开星卡片。
- 不变的：只有星真正上屏才开始、只有播完（reduced motion 下在播报时）才确认；回填的点亮从不庆祝；Ask 的点亮卡片；Refraction 变成可开始。

应用这边不存任何东西：是否庆祝只看事件源给的「未确认点亮」，确认后由事件源去掉（`LightingEventSourceContext`，生产默认是永不发事件、不发请求的空源）。Ask 里的点亮卡片只在本次会话的内存里（`store/litMomentsStore.ts`），刷新后消失；把卡片写进对话本身需要后端，留给 #3。

只有演示知识点 `demo-sine-cosine`（数学 · 三角函数）有章节；占位星的星卡片没有进入章节的按钮。

## 交互走查

```bash
node scripts/design-preview-flows.mjs --base http://127.0.0.1:5173
```

依次走：登录表单登录 → 从演示知识点的星卡片进入章节 → 下一课时每道题先答错、重试、再答对，直到完成课时（并确认路线图把它记为完成）→ Ask 发消息收到流式答复 → 账号菜单退出 → 打开通知铃 → 切换学科。完成课时后的画面存为 `.codex-screenshots/design-preview/flows/lesson-finished.png`。

每一步都在沉淀 2 秒（Ask 7 秒）后检查屏幕上的终态，而不是只看 URL 或某个事件出现过：例如切换学科后标题和切换器仍在 Physics、Ask 的问题和答复在气泡里各出现一次、通知面板先开后关。

然后是点亮时刻（`scripts/design-preview-lighting-flows.mjs`，每段各用一个新的浏览器上下文）：做完演示知识点剩下的课时 → 从章节回星图，落在三角函数星云的整团视野、地址是星云的，动画开始时这颗星读作「In progress」、播完读作「Lit」，动画只播一次、`aria-live` 播报「Sine and cosine is lit」→ 物理的 Refraction 读作「Ready to start」→ 从星图的输入框打开 Ask、进入一段对话，看到点亮卡片 → 刷新不重播、星仍点亮 → Refraction 的星卡片读作可开始 → 开 reduced motion：不播动画但仍播报，静态标签出现、几秒后直接消失、从未淡出 → 手机（390×844）上的动画与 Ask sheet 里的卡片 → 桌面与手机各一次：从全景（`/map/math`）在动画刚开始、星仍读作「In progress」时点这颗星，落在三角函数星云的整团视野、地址是星云的、途中从未经过星的地址，并逐帧记录星在屏上的位置，任何一帧离终点比上一帧远就失败（#145 C6）。全程还核对：动画开始时这颗星读作「Suggested next」、播完不再是（C11）；标题与静态标签记下放在哪一侧（`data-side`，C14）。帧序列与各状态截图存在 `.codex-screenshots/design-preview/lighting/`（环境变量 `LIGHTING_SHOTS` 可改目录）。任何一步失败、任何请求离开开发服务器、任何请求没有演示答复、任何控制台错误或警告，脚本都以 1 退出。

## 逐项核查

```bash
node scripts/design-preview-checks.mjs --base http://127.0.0.1:5173
```

2026-10-02 审计（#123）里预览与点亮时刻的每条发现各有一项核查（点亮只算焦点星系、推荐按学科、只在星真正上屏后确认——等待时星云点亮数不算它、从星的地址打开落在星云（#140）——、法意文案、Ask 消息保留、刷新回到原处、对照页不顶替档位、长名称），`--only 1,5` 只跑其中几项。

## 已知限制

- 点亮时刻只演示「演示知识点」这一颗；判据只看课时是否全部完成（#9 还要求每道题至少答对一次，演示数据里完成课时前已逐题答对）。
- Ask 的答复是固定文字（只有英文），不是 AI；新发起的老师求助只返回「等待中」。
- 点亮只在星真正上屏、所在星系在焦点、页面可见时开始，并在动画播完（reduced motion 下在播报）时才确认；星一直不在屏上时只是等着，不提示、不超时；等待期间这颗星一直画成「进行中」。
- 「最亮一刻才变金」与「落在星云」都要事件源能同步给出未确认的点亮（`known`）；将来 #3 接真实读模型时若只有异步读取，就退回 #51 的做法（星一出现就是金色、开到星层）。
- 回到星云时，星的读屏链接读作「In progress, 100% of lessons done」直到峰值——这是「先显示旧状态」的直接后果。
- 写操作只回一个合理答复；除了「完成课时」在本页内记住之外都不保存，刷新即复原。
- 浏览器模拟视口，不是真机（#114 已接受这一限制）。
- `src/dev/starmap.html`（#48 的星图台架）与 `src/dev/components.html` 只做离线渲染（同一层存储隔离与拦截，#135），不是完整的应用路由；看设计请用本预览。
