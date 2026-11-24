# Playwright 并行 teardown 未退出

- 状态：`IN_REVIEW`
- 发现时间：2026-09-09
- Owner：Frontend / Test Infrastructure
- 范围：Phase 1 非云端浏览器组合门

## 现象与证据

以下三份 spec 以 3 workers 组合运行时，16 条测试均显示通过，但测试进程在 teardown 阶段超过 4 分钟未退出；检查时残留两个 Playwright worker，仅持有 IPC pipe、KQUEUE 与 FSEvents 句柄，没有浏览器 TCP 连接：

```text
tests/e2e/opportunity-discovery.spec.ts
tests/e2e/g1-opportunity-workflows.spec.ts
tests/e2e/g1-quality-gates.spec.ts
```

同一命令增加 `--workers=1` 后，`16/16 PASS` 且在约 1.1 分钟正常退出，退出码为 `0`。因此产品断言结果有效，问题限定在并行测试进程回收。

## 影响与临时验证方式

- 不影响浏览器功能、五视口 visual baseline 或单 worker CI 正确性。
- 可能延长本地/CI 并行验收，并产生假性超时。
- 在根因关闭前，此组合门使用 `--workers=1` 作为可重复、fail-closed 的权威命令；不得删测试或吞掉退出异常。

## 解除条件

1. 在固定 Node 与 Playwright 版本下稳定复现并定位未释放句柄的拥有者；
2. 3 workers 连续运行 10 次，均在最后一条测试完成后 15 秒内退出；
3. 10 次均为 `16/16 PASS`、退出码 `0`，无残留 worker；
4. 移除临时单 worker 说明并回写本文件为 `DONE`。

## 验证命令

```zsh
PLAYWRIGHT_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
E2E_BASE_URL=http://127.0.0.1:3018 \
npx playwright test \
  tests/e2e/opportunity-discovery.spec.ts \
  tests/e2e/g1-opportunity-workflows.spec.ts \
  tests/e2e/g1-quality-gates.spec.ts \
  --grep-invert 'G1-12 REQUIRED' \
  --workers=3
```
