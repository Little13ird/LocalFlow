# SCAN-HASH-STALL-001 Hash 阶段停滞与取消回归

## 结论

**PASS**。真实 16GB 稀疏文件进入 Hash 阶段，Worker 心跳、当前文件和累计读取字节通过真实进度链路上报。

- Hash 读取最大进度：484507648 bytes
- 心跳样本：2
- Hash 进度样本：8
- 取消响应：7 ms
- 最终状态：cancelled
- 停滞分类：未触发；读取字节持续增长
- SQLite integrity_check：ok

## 断言

- PASS：heartbeatTimeout
- PASS：hashStall
- PASS：progressingHash
- PASS：enteredHashPhase
- PASS：currentFileExposed
- PASS：fileSizeExposed
- PASS：hashBytesAdvanced
- PASS：heartbeatAdvanced
- PASS：cancelWithinTwoSeconds
- PASS：cancelledPersisted
- PASS：noRendererError
- PASS：sqliteIntegrity

## 说明

该夹具验证正常大文件不会被误判为停滞，并验证取消会通过 AbortController 中止正在读取的流。稀疏文件只用于 Hash 控制流和逻辑字节测试，不代表真实磁盘吞吐。
