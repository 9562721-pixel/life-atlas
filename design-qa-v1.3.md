# Life Atlas v1.3 · Edition 02 设计质检

日期：2026-08-25  
视口：1200 × 768  
结论：通过

## 质检边界

- 重做范围：仪式封面、加载页、主地图。
- 保持范围：地图之后的各省画廊、省页、档案页及主体操作流程。
- 视觉原则：照片承载地点温度，地图承担记忆索引；雾白衬线标题、细小无衬线元数据、陶红动作色、边缘导航共同构成一套语言。

## 设计源与渲染证据

设计源：

- `design-evidence/v1.3-source/edition-02-cover-source.png`
- `design-evidence/v1.3-source/edition-02-map-source.png`

真机渲染：

- `design-evidence/v1.3-rendered/01-cover.png`
- `design-evidence/v1.3-rendered/02-loading.png`
- `design-evidence/v1.3-rendered/02b-loading-ready.png`
- `design-evidence/v1.3-rendered/03-map.png`
- `design-evidence/v1.3-rendered/04-province-flow.png`
- `design-evidence/v1.3-rendered/05-archive-flow.png`

源码—真机合并对照：

- `design-evidence/v1.3-qa/01-cover-source-vs-render.png`
- `design-evidence/v1.3-qa/02-loading-between-sources.png`
- `design-evidence/v1.3-qa/03-map-source-vs-render.png`

## 逐屏结论

### 仪式封面

- 全幅真实影像代替纸张底色，主体层级清楚。
- 标题、引文、装帧入口和版本信息均未发生裁切或重叠。
- 入口改为陶红，与既定省页和档案页动作色一致。
- 胶片颗粒由遮挡内容的强噪声降为近看可感知的纹理。

### 加载页

- 使用同一张影像由虚到实，不再切换到独立的功能型读条页。
- 进度、当前动作和完成按钮均提供明确反馈；最短等待约 2.4 秒，不人为拖长。
- 修复封面文字在加载页背后残留的问题，加载状态只保留一个视觉焦点。

### 主地图

- 中国地图直接成为影像上的索引，不再放进米色纸张或卡片容器。
- 已写省份、空白省份、当前位置和省份目录的状态区分可见。
- 侧栏、衬线标题、陶红状态色与后续省页/档案页共用同一语法。
- 34 个省级节点完整保留，台湾、香港、澳门仍在既定省级目录内。

## 主流程验证

真机依次完成：

1. 仪式封面 → 加载中（27%）→ 加载完成（100%）。
2. “看地图”进入中国主地图。
3. 从省份目录进入广东画廊。
4. “走进去”进入广东省页。
5. 打开广州记忆，进入既定档案页。

主体操作方案未改动；已认可的省页与档案页保持原实现。

## 工程验证

- TypeScript 类型检查：通过。
- 本次改动文件专项 ESLint：通过。
- 核心数据、身份、导入、洞察与转场测试：33/33 通过。
- 静态 App 构建与资源完整性校验：通过。
- macOS App 深度签名校验：通过。
- Git 差异空白与补丁格式检查：通过。

