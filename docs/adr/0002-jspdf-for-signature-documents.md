# ADR 0002：使用 jsPDF 生成签字版 Proposal PDF

- 状态：ACCEPTED
- 日期：2026-12-01
- 关联：Signature Ceremony / Executed Agreement

## 决策

在 `@signflow/web` 中引入 `jspdf@4.1.0`（MIT），用于服务端把冻结的 Proposal 快照与双方签名图片合成为可下载的签字版 PDF；公开签字页直接通过 API 以 `application/pdf` 内嵌预览并下载。

## 动机

用户明确要求“引入 PDF 库做真正的一键下载文件”。现有 Proposal PDF 依赖浏览器 `window.print()`，无法在客户提交签名后由服务端生成带双方签名的最终文档。

## 备选方案

1. 继续使用 `window.print()`：无需依赖，但不是真正的一键下载，且无法在服务端合成双方签名。
2. `html2canvas` + `jspdf`：能截图任意 DOM，但会光栅化文本、体积大、排版易漂移，不符合 PDF 内容一致性要求。
3. `pdf-lib`：MIT，适合修改已有 PDF，但当前没有可复用的服务端基础 PDF，仍需先生成页面内容。
4. `jspdf`：MIT，可确定性绘制文本、分页与嵌入 data URL 签名图，API 简单，适合当前冻结快照场景。

## 安全、成本与许可

- 许可：MIT；无商业许可费用。
- 不接收用户提供的 PDF 文件，不解析外部 PDF，降低恶意文件风险。
- 生成内容只来自服务端冻结快照与已校验的签名图片 data URL。
- 依赖仅在 Web 应用服务端生成文档时使用，不引入浏览器端额外暴露面。

## 后果

- 新增 `jspdf` 依赖与对应锁文件变更。
- 签字版 PDF 是冻结快照的规范化文档，不改变现有 Proposal Editor 的打印排版链路。
- 若未来需要像素级复刻完整 Proposal 设计，应另立 ADR 评估服务端 HTML→PDF 渲染方案。
