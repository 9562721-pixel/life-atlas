# Life Atlas v1.2 视觉修正版 QA

result: passed

## 本轮结论

- 仪式页不再出现照片、地点、编号或具体档案内容，只保留纸面、题句、翻开动作与局部光影。
- 皮肤入口仅存在于仪式页，并改为完整的装帧选择页；更换装帧会合上档案并返回仪式页。
- 等待页与主地图均不再提供即时换肤入口。
- 默认窗口与窄窗口下未发现文字互相覆盖；主地图底部索引改为可读的横向目录条。
- 光影只落在封面左下、地图右上及转场过程，没有每页通铺。
- 省页与档案页未改动。

## 关键证据

- 最终无剧透封面：`implementation/08-final-cover-no-spoiler.png`
- 最终装帧选择页：`implementation/09-final-edition-sheet.png`
- 最终地图页：`implementation/07-final-map.jpeg`
- 窄窗口地图页：`implementation/04-map-narrow.jpeg`
- 封面对照：`comparison/final-cover-side-by-side.png`
- 地图对照：`comparison/final-map-side-by-side.png`

## 已关闭问题

- P1：地图与照片区域的换肤按钮冲突。
- P1：换肤可在正文中随意发生，破坏仪式感。
- P1：目标光影在实际 App 中不可感知。
- P2：地图底部省份索引拥挤、过小。
- P2：窄窗口写实版标题换行重叠。
- P2：装帧弹层打开时背景内容仍暴露给辅助功能。
- P2：仪式页右下角档案样片提前剧透内容。

## 验证

- TypeScript 类型检查通过。
- 视觉组件 ESLint 检查通过。
- macOS App 已重新封装并通过代码签名校验。
- 实机验证装帧切换后返回仪式页，默认装帧已恢复为“纸本叙事”。
