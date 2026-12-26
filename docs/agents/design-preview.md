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
| 星球地面单独看（#859；页面上的在 `path=/map/math/cluster/math-linear-equations`） | `/src/dev/surface.html?region=english-verbs&progress=start&size=1440x900` |

预览挂的是**真实**的 `AppProviders`、`AuthBootstrap`、`AppRoutes`（由 `routeManifest.ts` 生成，与生产同一份路由与守卫）和 `AppLayout`，只是路由器换成 `MemoryRouter`。所以评审看到的就是会发布的那套页面；在页面里点来点去会改写地址栏的 `path=`，刷新停在原处。

## 参数

- `surface`：见下表；与 `path` 同给时 `path` 优先。
- `points`：演示天空 `src/dev/demo/sky/demoSky.ts` 的星数 `10` / `1000` / `2000`，默认 1000，只影响化学；数学、物理、德语、英语一律是真实知识库（101 / 35 / 52 / 83 点，数学加演示知识点、物理加「Refraction」，#747，见下文「星团」）。
- 数学与物理之间的跨学科前置（#868）一直都在：`src/dev/demo/clusters/crossSubject.ts` 抄自后端的 28 条。看法：`path=/map/physics&mapYears=1&mapYear=9` 选中「Waves & light」，或 `path=/map/math` 选中「Sine & cosine」。
- `lang`：`de` / `en` / `fr` / `it`；不给时按浏览器语言。界面文字和演示内容（章节、对话、通知、星名）同一种语言；在 /me 或账号菜单改语言后，后续请求也按新语言作答。
- `tier=simple` / `tier=full`：演示学生用小学档 / 中学档（ADR 0009，#901）。演示后端把它写成资料里的 `interfaceMode`，和学生自己选的一样，由应用的 `useInterfaceTier` 判定；不给时资料里没有这个字段，用中学档。小学档的首页和停靠在底部的提问按钮（#903）、学科星图（#904）、Ask（#905）已有画面，其余见 #899。Ask（#905）：问题里含 `1/3` 时，演示后端答一份带步骤和公式的回答，可以一步一步走完；预览的本地存储只在内存里，重新载入后看到第几步也就没了。
- 小学档学科星图的情形（#904，`src/dev/demo/mapYears.ts`）：`mapNext=<星座>` 把这一科的下一步放到那座（前一半点亮，下一颗在学、带推荐），`mapLit=<星座>,…` 把这些座全部点亮，`mapFresh=1` 什么都没学过，`mapGaps=1` 有答错的缺口；都要带 `sky=primary` 或 `mapYears=1`。例：`path=/map/math&tier=simple&sky=primary&mapYear=6&mapNext=math-fractions-decimals&mapLit=math-counting-to-1000,math-times-divide,math-plane-shapes`。复习提醒用 `surface=map-review-due`，点亮时刻加 `unlock=1`。
- `sky=primary` / `one` / `done` / `fails`（#903）：演示后端的天空换一种情形。`primary` 是生产的四科、小学生勾了三科，每颗星带年级，配 `mapYear=6`（小学四年级）看，物理应当不出现；`one` 只有数学；`done` 全部点亮，没有下一步；`fails` 读取失败，按一下页面（「再试一次」）之后才读得到。例：`path=/&tier=simple&sky=primary&mapYear=6`。
- `signedIn=0`：以未登录访客打开（`login` 默认如此）。
- `longNames=1`：（仍是星团以前的演示天空，经预览自己的星图数据源，见下文「星团」）星云用四语里最长的名字（经预览自己的星图覆盖，`withLongNebulaNames`）；全景只画悬停的那团星云名，放大后（#134 按星云屏上大小淡入）才看得到。
- `newcomer=1`：（仍是星团以前的演示天空，经预览自己的星图数据源，见下文「星团」）新生的天空（`src/dev/demo/sky/newcomer.ts`）：零点亮、零进行中，所有星都可开始（ADR 0004）；每个在修学科按 #474 推荐外缘里课程顺序上的第一颗，数学是「Integers」（占位星，没有章节）。用来看首次落点（方案 A，`docs/research/user-onboarding-design.md`）。演示知识点跟着页面里完成的课时走：做完它的课时就点亮，推荐随之移动。新生和老用户一样落在首页（`/`，太阳系）。新生的资料里没有年级、也没有勾科目，所以首页先出现「关于你」（#591），行星等在卡片后面：年级下拉的选项和四语名称来自演示后端的 `choices.grade`（与后端 `message_catalog` 同一份，前端不另存），科目按星图的星系列出、在修的预先勾上；「Fertig / Done」写进演示后端的资料（`PATCH /students/me/profile`，年级只收列表里的码值，形如码值但不在列表里的答 422 `profile_choice_unknown`，与 stoa-backend#310 一致），勾了两科以上时多一行单选「Which one do you want to start with?」，选中的那科存为科目里的第一个，首页的起点行星就是它。之后按年级推荐：选中学年级（初中：7–9 年级或「Sekundarstufe I」；高中：「Sekundarstufe II」，演示后端的年级列表最后一项，stoa-backend#419）时数学推荐换成演示知识点（reason `grade`），镜头落到三角函数星云，气泡说「For your year group, start here: Sine and cosine」，能直接「Start this star」；选小学年级时仍是「Integers」，气泡同样说按年级。卡片之后行星淡入，Murmi 说「This is your galaxy. …」，起点行星带起点信标；点行星进它的星图，那里照旧是首次落点（单独的「在学哪科」已删除，由首页的这一行代替）。「Später / Later」或 Esc 跳过：起点是第一个在修学科，落点照旧是「Integers」；本标签页内不再问。直接打开星图地址（通知、书签）而卡片还没答完时，星图把学生送回首页答卡片，答完或跳过后回到原地址。新生也没有问过任何问题：Ask 里没有演示对话（只有在页面里新建的），所以练习页上答错或一分钟没作答时会出现「卡住了？」提示（#586，见下文 `lesson-first`），第一次打开 Ask 时是带三条示例的空状态，第一条回答出来后有 Ask 的首次导览（#677，只剩指向「Ask a teacher」这一步，见下文 `onboarding`）。`map-newcomer`、`onboarding`、`lesson-first` 界面自带这个参数。
- `newcomer=kb`：新生，但走生产数据源（演示后端的 `GET /practice/knowledge-map` 直接按新生答），所以是真知识库的星座天空，转盘信息卡上有「开始 / 继续」按钮。界面的 `grade` 字段再把年级和数学写进资料，「关于你」不问。`map-newcomer-start`、`chapter-first`、`first-reveal` 自带。
- `aboutYou=later`：本标签页里「关于你」（#591）已按过「Later」，新生直接看到后面的首页揭示与落点；`map-newcomer`、`home-reveal`、`home-brighter` 自带。
- `guide=fresh`：演示账号还没看过首页的银河揭示（`galaxyReveal`）和「更亮了」那一句（`galaxyBrighter`），也没看过星图的情境提示（同 `tips=fresh`）。不带这个参数时前两者记作已看过（写进预览自己的 localStorage），别的界面照旧不出引导。旧的星团提示、缩放提示和路线导览已随新手引导删除。`map-newcomer`、`onboarding` 等新手界面自带。
- `guideStage=auto`：Murmi 的分步引导（#787）还没开始过：新生第一次站到学科星座树上时，第一段自己开始；`guideStage=<段>[.<步>]`：星图（或演示课堂）一出来就从这一段（`map` / `ask` / `classroom` / `advanced`）的这一步开始，如 `ask.add`、`classroom.chat`。步骤 id 见 `src/features/guide/guideModel.ts` 的 `GUIDE_STAGES`。不带这个参数时引导记作已开始过，别的界面照旧不出引导，只能从左下角星星的菜单里开始。`guide-*` 四个界面自带。
- `period`：使用期限提示（#616，stoa-backend#343）。`soon` 剩 3 天（家长付）、`today` 最后一天、`expired` 已到期（自己付）、`own` 期限在几个月后但由孩子自己付（家长端那一行最长）；不给时期限在几个月后，不出横幅。`expired` 时提问框也停用（#615）。演示后端的 `GET /students/me/entitlement` 和 `GET /parents/me/usage-period` 都按它作答。
- `album`：收藏册的空状态（`/me/album`）。`near`：演示学生已收集的星座各熄掉最后一颗，一个都没收集，顶部是差得最少的那座（「Your first constellation is close」）；`start`：全部未开始、没有推荐，顶部是推荐的起点（「Collect your first constellation」）。只改演示天空，星图上同样生效。
- 家长页面（#790，`src/dev/preview/parent.ts`）：`role=parent`，从 `path=/parent` 进。孩子页（`/parent/children/demo-student`）只有本周数字和五个入口，内容在 `/topics`（薄弱主题、科目、按星星的答题）、`/history`、`/progress`、`/report`、`/settings`（语音开关）。演示孩子有年级、本周数字、最近活动、按星星的答题和薄弱主题，文字跟页面语言。`parentEmpty=1` 是还没开始学的孩子（没有年级、列表全空、还没有周报）；演示孩子有 128 颗星有答对的题，看「先显示 5 条、再展开」，`parentStars=few` 只有两颗；`parentAccount=unverified` 家长邮箱还没验证，`checking` 有一项用量 STOA 还在核对（家长端不当成待办）；`parentFails=<页>`（`account` / `report` / `progress` / `history` / `summary` / `children` / `profile` / `voice`）读失败（连同应用自己的一次重试），点「重试」成功。
- 语音提问（#697，`src/dev/preview/voice.ts`）：`voice=on` 表示家长已允许演示学生用语音提问（不给时和真孩子一样是关的，麦克风只显示系统听写说明）；麦克风默认是替身：页面自己用 AudioContext 发一个轻声音调，真实的录音（Web Audio 加 audio worklet，#726）照常把它写成 16 kHz 单声道 WAV，不弹权限框（`mic=real` 用真麦克风，`mic=denied` 模拟浏览器拒绝）。转写接口在演示后端里照后端的顺序先查开关、类型（只收 WAV，stoa-backend#542）、2 MiB、空录音和 WAV 头里的时长，等 1.2 秒后答一句固定的话（按页面语言）；最后收到的那段录音的类型、字节数和秒数记在 `window.__stoaLastVoiceRecording`。`voiceFails=unavailable` 第一次答 503、重试成功；`refused`（502，模型拒收，不可重试）/ `limit` / `unsupported` / `silent` / `tooLong` / `unreadable` / `notAllowed` 一直答对应的错误码。`role=parent` 以演示家长登录，打开 `path=/parent/children/demo-student` 看「允许语音提问」开关；家长改的开关就是学生读到的那个（页面不刷新时）。组件画廊的 Composer 一节也有两个开了语音的提问框。
- 虚拟课堂（#696，`src/dev/preview/classroom.ts`）：`role=teacher` 以演示老师登录（看 `/teacher/requests/demo-help-1` 的「进入课堂」和老师的课堂）；`classroom=unavailable` 让入场接口答 503 `classroom_unavailable`；`classroom=boardFails` 给一个永远加载不出来的白板地址；`mic=denied` 模拟浏览器拒绝麦克风；`teacherRequest=offered` 让 `demo-help-1` 处于已分派、未接单（老师要先按「接单」才有回复框，没接单就发回复时演示后端答 409 `help_request_not_accepted`，#705），`teacherRequest=withdrawn` / `expired` 看求助已撤回 / 已过期的提示。白板是本地的替身页 `src/dev/whiteboard.html`，语音是替身连接器，不连 Daily。学生在 Ask 里请求老师后留在对话里（#705，不再自动进课堂），`TEACHER_JOINS_AFTER_MS`（8 秒）后演示老师接单。按「Ask a teacher」总是先选「文字回答 / 线上课堂」，每种下面写本周还剩几次（#705，stoa-backend#482）。演示学生默认是线上课堂套餐（文字 2/2、课堂 1/2）；`helpPlan=teacherSupported` 看只有文字回答的学生（课堂锁住，写「线上课堂选项可用」），`helpPlan=classroomUsedUp` 看本周课堂已用完。选了课堂、演示老师接单后，求助卡片上出现「进入课堂」；点了先看麦克风说明再进课堂（白板、语音替身同上）：`micPermission=granted` 直接进，`prompt`（默认是浏览器真实状态）先说明再按「继续」，`denied` 说明怎么在浏览器设置里打开，可以「不开麦进入」。学生端文案不写「套餐 / plan」和价格（卡片 007 冻结，`familyCopyHasNoPrice` 守着），只说「线上课堂选项」。老师那边加 `helpMode=classroom` 看课堂方式的 `demo-help-1`：接单后主按钮是「进入课堂」、没有回复框，页面里有「线上课堂」一节和唯一的「标记为已解决」；不加时是文字回答：接单后是回复框，下面一个「标记为已解决」。没有「Start review」，也没有结案备注框。
- 老师的接单状态（#768）：`role=teacher&path=/teacher/availability`，页面最上方是「接单状态」卡片和唯一的切换按钮。演示老师默认可接单；`teacherDispatch=paused` 看因漏接被后端暂停的老师（从铃铛 `teacher_dispatch_paused` 点进来看到的样子），`teacherDispatch=unset` 看从没设过状态的老师。切换只发 `PATCH { status }`；科目和时段表单只发 `{ subjects, weeklyAvailability }`，演示后端照后端规则沿用原状态，从没设过的老师第一次保存即为可接单。状态只在本标签页内保留。
- 老师的列表和资料（`src/dev/preview/teacher.ts`）：`role=teacher&path=/teacher` 有五条求助，按后端的顺序（最新在前，已解决的夹在中间）：没有科目、课堂且快超时、已解决、演示请求 `demo-help-1`（处理中，已超时）、低优先级已解决。只有 `demo-help-1` 能接单和回复，其余只能打开看。`/teacher/profile` 的科目和时段与「接单状态」页保存的一致。`demo-help-1` 的备课表有第一个问题、最后一个问题和一颗星，没有上传文件。演示老师的时段故意不按星期排（周五、周六、周四两段），看页面自己排好；`teacherReplies=several` 给 `demo-help-1` 三条乱序的已发回复。
- 没有科目的求助（#745，stoa-backend#637）：`role=teacher&path=/teacher/requests/demo-help-1&helpSubject=none` 让演示后端在求助详情里给 `subject: null`，标题下那行只写年级，不出现「null」或原始 id。
- `answerFails=once`：练习页判题（#733）：每道题第一次按「Antwort prüfen」时演示后端答 503（「Deine Antwort konnte nicht geprüft werden」），第二次照常判分；两次都等 1 秒再答，可以在等待中再点、改选，看答案是否锁住、判定是否落在交出去的那个答案旁。
- `fresh=1`：清掉演示后端在本标签页里记住的状态（已完成课时、点亮与确认、Ask 里新建的对话和发出的消息，见下文「演示后端的状态」），回到 #116 的开场状态。

页面里一旦移动过，地址栏就始终写回 `path`；登出后写回 `signedIn=0`，在页面里改过语言后写回 `lang`。所以刷新总是回到离开时的那一页、那个登录状态和语言。

| surface | 路由 | 状态 |
| --- | --- | --- |
| `login` | `/login` | 可看 |
| `map` / `map-nebula` / `map-star` | `/map/math`、`/map/math/geometry`、`/map/math/geometry/demo-sine-cosine` | 可看；生产星图（#747）：全景是数学四个星团、团名常显、没有星名；`map-nebula` / `map-star` 是放大到「几何」星团 / 演示知识点，照旧出星名和星卡片（#134 的无级缩放）；星团里的星按章节排成横条，第 1 章在最上面，每条从星团左边起、沿路线从左往右；演示知识点的星卡片「Continue」进入章节。在全景里点星团（或 Tab 到星团名按 Enter）进它的路线场景 |
| `map-cluster` | `/map/math/cluster/geometry` | 可看：「几何」星团的路线场景（#747），盖在星图上淡入；像地铁图：默认只画从左到右的主线和每颗支线星的一条线（从它最右边的团内前置来），支线沿前置所在的车道平行延伸，左边一列是通往其他星团的入口（每个外团一枚，写总星数，默认没有虚线）；悬停、聚焦或选中一颗星才画出它的全部前置、到所需入口的虚线和它解锁的星，其余变暗；路线分成几个章节（`src/features/starmap/route/chapters.ts` 的表，像多邻国的单元）：每段列上方有章节头（编号、名字、「3 / 7 lit」），主线上有刻度分隔；鼠标移到某章那段主线或章节头（触屏点章节头，再点或点别处取消；键盘聚焦章节头也一样），只亮这一章还没点亮的星和它们之间的线，其余变暗，选中一颗星时以星为准；星卡片上写「Chapter 2 · Triangles」；打开时滚到推荐点——演示知识点，它的卡片「Continue」进入真实的演示章节。「Back to the star map」淡出、回到星图（从星图点进来时回到离开时的视角，直接打开时回到全景）。减弱动效下不淡入淡出。截图等 `[data-cluster-route]` |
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
| `ask` / `ask-conversation` | `/ask`、`/ask/demo-ask-sine` | 可看；桌面为侧栏，手机为全屏 sheet；`demo-ask-sine` 带一位进行中的老师；能发消息（答复为固定文字）、请老师（选「文字回答 / 线上课堂」时有一行「The teacher will see this conversation.」；等待中的卡片说「We'll let you know when a teacher picks it up – you can keep working in the meantime.」，不承诺时间）。加 `newcomer=1` 看还没有对话时的空状态：按科目三条示例（有推荐知识点时第一条是「Explain … to me」），点一条就作为新问题发出，下面一行说 + 能发照片或文件（`voice=on` 时再说麦克风） |
| `ask-find-star` | `/ask/demo-ask-light` | 可看：找星（#487）。物理对话里最后一条回答带目标知识点（数学的演示知识点），回答下有一张「在星图上看路径」卡片；点了收起 Ask、星图飞到那颗星并打开星卡。在任何对话里发一句带 `#star` 的问题，演示后端的回答就带上物理的「折射」（`DEMO_FIND_STAR`，另一个星系），流式与重新读取都能看到卡片；问题里有 sine / Sinus / sinus / seno（整词）时，回答带数学的演示知识点（`demoTargetFor`，#586「找我自己的星」的示例说法靠它） |
| `ask-sections` | `/ask/demo-ask-fractions` | 可看：回答分板块（#506）——步骤各带「这一步没懂」、答案直接显示，答案下面是两条常见错误（#683，一条带错因类别、一条不带，类别不显示），提示与类似练习逐条点开，知识点为标签；回答建议找老师，下面的「找老师」是醒目版并带本周剩余次数（不建议时是一行低调的按钮，见 `demo-ask-light`）。快捷回复（#682）：这条回答下、「找老师」上面有三个快捷回复按钮，点一个就当作学生打了这句话发出去（普通追问，不带引用），发送中按钮不能再点。在任何对话里打字发问，演示后端的答复带两条快捷回复（「Can you say that more simply?」「Give me an example」）；点其中一条，答复换成一条（「One more example, please」）；再点它，答复不带快捷回复，按钮不留空位（`demoQuickRepliesFor`）。只有最新一条回答下有按钮 |
| `me` | `/me` | 可看 |
| `account-menu` | `/me` 并自动打开头像菜单 | 可看，能退出（回到登录页） |
| `language-first` | `/` | 可看：首页上的语言卡（#627，`languageFirst=1`、`guide=fresh`），居中，行星等在后面；选一种语言整页立即换成它，「Continue」之后是「关于你」。截图等 `[data-language-first] [data-shown]` |
| `about-you` | `/`（「Done」或「Later」后行星淡入，点行星 → `/map/<学科>`） | 可看：首页上的「关于你」（#591，见上文 `newcomer=1`；`guide=fresh`），居中，行星等在后面。年级下拉获焦，在修科目预先勾上；勾两科以上时多一行「Which one do you want to start with?」（默认第一个勾的）；Esc 等于「Later」；不选年级就按「Done」，年级下面说缺什么并读出；截图等 `[data-about-you] [data-shown]` |
| `home-reveal` | `/` | 可看：卡片之后的首页（新生，「关于你」已按「Later」，`guide=fresh`）：行星淡入，Murmi 一个气泡（宽屏左上，手机在底部）说「This is your galaxy. Each planet is a subject; the sun shows how many stars you’ve lit in total.」，起点行星（「关于你」存的第一科，否则第一个在修学科）带动效库的起点信标（两圈细环，减弱动效下一圈静止），这期间不画「上次学到」。「Got it」、✕、Esc 或点任一行星就结束，每个账号一次（localStorage `galaxyReveal`）。截图等 `[data-galaxy-reveal] [data-shown]` |
| `home-brighter` | `/` | 可看：点亮第一颗星之后回到首页（新生做完演示知识点，揭示已看过）：太阳的进度环从零画一次、计数弹入一次，「Continue learning」卡上方一行「Your galaxy got a little brighter. Next time, pick up from ‘Continue learning’.」，点它（或卡）或 8 秒后消失；每个账号一次（`galaxyBrighter`），只给看过揭示的账号。截图等 `[data-galaxy-brighter]` |
| `map-newcomer` | `/map/math` | 可看：新生首次落点（「关于你」已按「Later」，`aboutYou=later`；`guide=fresh`）。没有点亮、没有进行中：落点停在所选学科的全景上，转盘停在推荐星所在的星座，Murmi 一个气泡挂在信息卡的主按钮上（2026-12）：宽屏站在按钮左边、与它齐平，手机上贴边横跨在卡上方、正中星座让出那一段。「Each constellation is a chapter, and its stars are what you’ll learn. Start with the first one.」，另有「Find my own star」（#586）和「Look around first」。起点「Integers」是占位星，没有章节，所以这里按卡上的按钮仍是打开星座（演示里的退路）；看「开始」直接进章节用 `map-newcomer-start`。截图等 `[data-cluster-landing] [data-shown]` |
| `map-newcomer-start` | `/map/math` →「Start at 01」→ `/chapter/<那座的第一颗星>` | 可看：同上的首次落点，但走生产数据源（`newcomer=kb`）：真知识库的星座天空，资料里已有初中年级、勾了数学，「关于你」不问；推荐星是演示知识点，转盘停在「几何」那座，Murmi 挂在卡上的「Start at 01」旁边。新生按「开始」直接进那颗星的章节页（不经星卡片），落点记作已落过。知识库的星在演示里没有章节，所以那一页是「找不到这一章」；看章节页的第一次提示用 `chapter-first`。截图等 `[data-cluster-landing] [data-shown]` |
| `chapter-first` | `/chapter/demo-sine-cosine` | 可看：第一次进章节（2026-12）：新生、一颗星都没亮、这一章还没开始，章节页头部的 Murmi 那句换成挂在当前这一站卡片上的「Finish these stops and the star lights up.」；点了这一站就记作看过（按账号），之后头部照旧。截图等 `[data-chapter-intro]` |
| `guide-map` | `/map/math` → `/map/math/cluster/<星座>` → 选中一颗星 → `/map/math` | 可看：Murmi 分步引导的第一段（#787，`guideStage=auto`，什么都没开始过的新生，自己开始，每个账号一次）。七步：每颗行星是一章，离地面近的先来 → 小飞船飞向下一章，点它（点别的星座也行，后面就讲那一座）→ 卡片上的「Builds on」「Leads to」，打开它 → 顺着光从左到右，点一颗星 → 星卡片，学习从「Start」开始（Murmi 从不替学生按；学生自己按了，这一段就算走完，不再问）→ 回到星图 → 灯塔按钮（只指着，不打开；没有这个按钮就跳过）。最后问要不要接着下一段；「Not now」或「Skip」之后说一次以后从左下角的星星再看。每一步等学生自己做了那件事或按「Next」，**从不按时间往下走**；「Back」回上一步，Esc 等于「Skip」。引导在时别的气泡和提示都让开，气泡不盖住被指的元素、卡片、角上的按钮和 Ask 输入栏；手机上每一步停在固定的地方（页头下、输入框上、星卡上或被指的按钮上），挡着它的角上按钮先让开，星座里的路线也给它让地方。气泡从头到尾是同一个，每一步滑到新位置，最后收进左下角的星星；看动效加 `motion=full`。左下角星星的面板里有四段的菜单。加 `fresh=1` 从头再看。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-ask` | `/map/math` | 可看：引导第二段（`guideStage=ask`），在 Ask 输入栏上：输入框 → 麦克风（没有这个按钮就跳过）→「+」→ 照片、文件或手机。不替学生发问题、不录音、不打开选文件的窗口。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-classroom` | `/map/math` → `/classroom/demo` → `/map/math` | 可看：引导第三段（`guideStage=classroom`）：「Ask a teacher」和老师帮忙的两种方式（屏幕上没有回答时是气泡里的静态小图）→ 按「Next」进演示课堂（不连老师、不用额度）→ 聊天 → 白板 → 离开，回到星图。手机的分页布局下先说点哪个标签。截图等 `[data-guide-bubble] [data-shown]` |
| `guide-advanced` | `/map/math` → `/classroom/demo` | 可看：引导第四段（`guideStage=advanced`）：复习、错题 → 演示课堂里的笔、橡皮、清空、照片、在照片上标出来；走完在课堂里说引导走完了。截图等 `[data-guide-bubble] [data-shown]` |
| `first-reveal` | `/map/math/math-plane-geometry/demo-sine-cosine` → `/map/math` | 可看：第一颗星点亮（2026-12）：新生做完演示知识点的课时，回到星图，点亮的光晕之后拉远到全景，转盘转到下一颗推荐星那座，Murmi 站在它旁边：「Your first star is lit! When a whole constellation is lit, it goes into your collection. Next: …」，「Show me the next star」和「Got it」。截图等 `[data-first-landing] [data-shown]` |
| `onboarding` | `/activate?token=demo-invitation` → … → `/`（卡片、行星揭示）→ 点数学 → `/map/math` → `/map/math/cluster/numbers?star=numbers-1` → `/chapter/demo-sine-cosine/…` | 可看：首次登录一路走完（#769 起落点是全景，Murmi 站在「Integers」所在的星团旁边；点这个星团进场景，「Find my own star」在场景里，见 `map-newcomer`）。激活邀请、登录、「关于你」（#591，见上文 `newcomer=1`；选中学年级则直接落到演示知识点，下面这段「找我自己的星」改用「Later」跳过后再走）、（跳过且修多科时）回答在学哪科、落到「Integers」，然后（#586）：点「Find my own star」→ 气泡收起，底部 Ask 输入框获焦、高亮一次（减弱动效下只淡入淡出），上方出现按科目给的 2–3 条示例说法（数学三条），Esc、打字或打开 Ask 都会收起示例 → 点「We're doing sine and cosine at school」（各语言同一条）→ Ask 打开、作为新对话发出 → Ask 的首次导览（#677，只剩一步）：第一条回答出来后，Murmi 指向回答下面的「Ask a teacher」：「Didn't help? A real teacher can take a look.」，只有「Got it」。麦克风和「+」不再是导览的步骤，由 Ask 的空状态那一行说（见 `ask`）。非模态、不抢焦点，「Ask a teacher」高亮一次（减弱动效下只淡入淡出），`aria-live` 读出；指着老师时打字、「Got it」或 Esc 结束导览（Esc 只收导览，再按一次才关 Ask），本标签页内不再出现。宽屏的升起面板、地图旁的面板、全屏和手机底部面板上都一样；截图等 `[data-ask-tour-bubble="teacher"]` → 回答带演示知识点的卡片 → 点「See the way on the star map」→ 路径与 Murmi 的建议（找星 #489，未改）→「Learn Sine and cosine right away」进章节 → 开始第一课。示例发起的那段对话也算学生问过 Ask，所以走过这一步之后练习页**不会**出现「卡住了？」提示；它单独看 `lesson-first` |
| `lesson-first` | `/chapter/demo-sine-cosine/demo-sine-cosine--seiten--1` | 可看：还没问过 Ask 的学生在练习页上像是卡住了（#586 第 3 步，改版）。进页面时**不**出现；第一次答错，或一道题一分钟没作答（这个界面自带 `stuckAfter=3`，3 秒；别的地址可加 `stuckAfter=<秒>`，要看答错触发就给大一点的数并加 `fresh=1`），先到先算。Murmi 说「Stuck? Ask me – you can also send me a photo.」：宽屏在右边缘的 Ask 标签左边、小箭头指着标签，标签高亮一次；窄屏在底部输入框上方，输入框高亮一次。非模态、不抢焦点，`aria-live` 读出；打开 Ask（点标签、在输入框打字、问这段）、「Got it」或 Esc 就算看过，按账号只出一次（localStorage；帮助星里「再看一遍提示」会让它重新出现）；Ask 开着、测验中、问过 Ask 的学生都不出现。打开 Ask 后是空状态：练习页给三条针对这道题的示例（「I don't get this exercise. Can you explain it?」等），下面一行「You can also send a photo or file with +.」（`voice=on` 时加「or tap the mic to talk」）。截图等 `[data-stage-ask-tip]` |
| `lighting` | `/map/math/geometry/demo-sine-cosine` | 可看：打开前把演示知识点的课时全部记为完成、点亮尚未确认；打开这颗星的地址，落在它所在星云的整团视野（地址换成星云的，#140），在这颗星上播放一次点亮动画（#51）；截图等动画结束（`data-lighting="done"`）后再拍 |

演示知识点按知识库的形状组织（#501，stoa-backend#127）：三颗小星是题型 `demo-sine-cosine--<题型>`，练习集 id 是 `<小星>--<阶段>`；「Begründen und Beweisen」是拓展小星，做完只点亮它自己，星只按三个核心课时点亮。演示后端也答 `GET /practice/knowledge-map`（按页面的 `points`；`view=skeleton` 时不带小星）和 `GET /practice/knowledge-map/stars`（#503，一颗星和它周边的星，带小星与练习集），章节和小星页从后者读小星的点亮、提示和练习集归属。星图也读这两个接口，经生产的数据源（见下文「星团」）。

### 星团（#747）

预览里的星图走生产那一条路：`PreviewLighting` 默认不再提供自己的星图数据源，应用自己的 `KnowledgeMapSourceProvider` / `readModelSource.tsx` 读演示后端的 `GET /practice/knowledge-map`，由 `placed()` 的 `layoutClusteredSky` 聚成星团，`StarMapRoute` 的 `onOpenCluster` 在全景点星团时进路线场景 `/map/:subjectId/cluster/:clusterId`。没有预览专用的开关或跳转改写。

演示后端的天空（`lighting.tsx` 的 `demoFollowedSky`）里，数学、物理换成真实知识库，德语、英语从知识库加进来（`src/dev/demo/clusters/knowledgeBase.ts`，从后端 `knowledge_base_stars.json` 生成、不手改；数学、物理、英语源自 cn-math-taxonomy，CC BY-NC 4.0，德语为 STOA 自写；`withKnowledgeBase`），按 `src/features/starmap/route/clusters.ts` 的映射表聚成星团：数学「数与运算」「几何」「方程与代数」「数据与概率」四团，物理三团，德语四团，英语四团；四科都算在修，学习状态是造的（每团沿路线点亮前几颗，下一颗进行中、是该科第一团时为推荐，每第六颗点亮的星有到期复习卡）。各科星团按映射表的顺序排（`clustersOf` 和星空的星团列表都按表，不看后端的 topic 顺序），预览和生产一样；演示数据的星云保持后端的 topic 顺序。演示知识点「Sine and cosine」放进知识库的 `geometrie`（排在「Trigonometrie」之后），是数学的推荐，所以「几何」的路线场景打开在它上面，「Continue」进真实的演示章节。其他知识库星没有演示章节，它们的「开始练习」进章节路由后显示章节的「找不到」状态。物理的「Refraction」（演示天空里需要演示知识点的那颗）放进知识库的 `physik-optik-akustik`，排在光的传播之后，仍只差演示知识点这一个前置。化学仍是演示天空，未在修，每个 topic 各成一团（映射表里没有）。

`newcomer=1`（含 `map-newcomer`、`onboarding`）和 `longNames=1` 仍由 `PreviewLighting` 提供星团以前的演示天空（`readDemoStarMap`）；`newcomer=1` 的天空再按生产的方式排成星团（`layoutClusteredSky`，每颗星带上章节），所以首次落点停在全景、Murmi 站在星团旁边（#769），点星团进的是星团场景；`longNames=1` 的不排，星图引擎的全景规则和点星团进场景对它同样生效，只是每个演示 topic 各是一团。星图走生产数据源时 `demo` 为假，所以不显示 Demo 横幅。

### 星球地面（#859）

`src/dev/surface.html`（`surfaceBench.tsx`）单独画出「降落到星球」的地面 `src/features/starmap/surface/`；学生页面上由 `src/features/starmap/regionSurface/RegionSurface.tsx` 用它（星座页，第 2、3 级）。星座、顺序、前置和短名都是真实知识库的（`surfaceData.ts`），和其他台架一样先断开后端。

- `region=<星座>`：看哪一座；`overview=math|english|german|physics`：这一科的全部星座缩略图，点开看大图。
- `lang=en|de|fr|it`；`progress=fresh|start|middle|done`：没学过 / 学完第一处、第二处在学 / 学到一半 / 全部学完。
- `size=1440x900`：画布大小，宽度不到 768 用手机排法；`select=<n>` 选中第 n 处，`0` 不选。
- `bare=1` 不显示台架自己的控件（截图用）；`card=0` 不显示页头、卡片和提问栏的占位。
- `landing=1` 先播降落动画，「Land again」重播；再加 `at=<毫秒>` 停在那一刻，例如 `landing=1&at=1200`。系统关了动画时浏览器报告减弱动效，直接显示完成画面。

数学（土星）在学生页面上不是这块地面，是「星球地图」`src/features/starmap/planetMap/`，没有单独的台架，在预览页看：`/src/dev/preview.html?path=/map/math/cluster/math-counting-to-1000&sky=primary&mapNext=math-counting-to-1000`；刚学会一处、火箭飞下一段：`/src/dev/preview.html?surface=lighting-unlock`。它的排布由 `tests/component/planetMap859.test.ts` 检查。

排布规则由 `tests/component/planetSurface*859*` 对全部星座、四种语言、五种画布逐一检查；改了 `geometry/` 先跑它，再看四张缩略图页。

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

- **最亮一刻才变金（F1）**：未庆祝的点亮在星图上先画成「进行中」（星云与星系的点亮数也先不算它），直到动画最亮的一刻（`flare.ts` 的 `FLARE_PEAK_MS`，540 ms：进度环走满、收进圆芯，暖光最亮）才换成点亮的金色。做法在接缝上：事件源可选的 `known()`（同步给出未确认的点亮，演示事件源有，生产空源没有）→ `lighting/useLightingStage.ts` 把这些点按「进行中」交给渲染器；覆盖层在峰值调 `onReveal`。覆盖层读的仍是真实地图，所以照样知道它已点亮。渲染代码没改。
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
- 点亮只在星真正上屏（学科星座树盖着画布时，是它所在星座的行星、或收着它的「根基」在画面里、没被卡片盖住）、所在星系在焦点、页面可见时开始，并在动画播完（reduced motion 下在播报）时才确认；星一直不在屏上时只是等着，不提示、不超时；等待期间这颗星一直画成「进行中」。
- 「最亮一刻才变金」与「落在星云」都要事件源能同步给出未确认的点亮（`known`）；将来 #3 接真实读模型时若只有异步读取，就退回 #51 的做法（星一出现就是金色、开到星层）。
- 回到星云时，星的读屏链接读作「In progress, 100% of lessons done」直到峰值——这是「先显示旧状态」的直接后果。
- 写操作只回一个合理答复；除了「完成课时」在本页内记住之外都不保存，刷新即复原。
- 浏览器模拟视口，不是真机（#114 已接受这一限制）。
- `src/dev/starmap.html`（#48 的星图台架）与 `src/dev/components.html` 只做离线渲染（同一层存储隔离与拦截，#135），不是完整的应用路由；看设计请用本预览。
