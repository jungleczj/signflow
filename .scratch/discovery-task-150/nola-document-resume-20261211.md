# NOLA 公开附件独立 Range 合同

OUR DESIGN / 2026-12-11：本包只新增 `public_document_fetch.py`、合成测试、专属证据族和新私有目录，不改旧 NOLA 程序、捕获、台账、DB 或 Git，不创建分支。目标仍为原件1125686实际发布的 GetDocument URL；不猜链接、不切域名/代理、不重启旧24次请求作业。

新独立策略限16次请求、32,000,000接收字节、90秒。先核当前 robots200或404；首个Range为64KiB，只有真实206且Content-Range/start/end/total/完整body长度匹配才接续，随后最多3MB块。服务器返回200忽略Range、401/403/429、重定向、版本变化、partial或预算到限立即停，无整读回退或重试。TLS严格验证、公共DNS与同源边界由纯核心和注入transport共同约束。

每个响应先私有保存真实HTTP/UTC/body完整性与hash；IncompleteRead或客户端片段只记partial hash，无整件hash/proof。跨块顺序、total、ETag/Last-Modified保持一致；缺版本validator的多块即使拼完仍不得升级rawProof。旧4MB前缀仅比较新首段，不充当可信cache、不跳过新读取，原字节及更正文件保持不变。

TDD：10项初始测试/19个含subtest断言因缺能力失败；随后增加精确总字节与deadline场景，12项定向测试通过。真实一次run及最终证据在本合同后追加。所有实际内容仅私有；不将含PII的PDF图像输出到prompt。

## 真实一次执行终态

OBSERVED：2026-12-11新策略实际仅执行2次GET，耗时3.55秒，总接收66,782字节：当前robots真实404（1,245字节）；对原实际发布文档发送 `Range: bytes=0-65535`，服务器返回真实HTTP200，未按Range返回206。客户端在65,537字节哨兵处停止该响应读取，记录 `bodyComplete=false / errorType=ClientReadLimit`，并立即以 `RANGE_UNSUPPORTED_HTTP_200` 结束。本轮没有第二次Range探测、没有整读回退、没有切代理/域名、没有登录或重定向跟随；不是对整个政府站所有文档都不支持Range的断言。

OBSERVED：新65,537字节片段与旧片段对应首段一致，但只证明这两个已观察前缀相同。两者均不充当完整原件，也不作为可信cache复用；旧4,000,001字节文件及更正记录保持原样。新响应只保留 partialBodyHash，不设置完整 responseBodyHash；没有 documentHash、没有 assembled PDF、没有验证成功的206块，`rawProofReady=false`、`archiveCommitted=false`。

完整PDF不存在，因此未执行申请表/封面角色、电话、邮箱、页码提取，也没有渲染任何含PII页面；这些保持 `NOT_RUN_NO_COMPLETE_VALIDATED_DOCUMENT`，不能记为0联系人或附件已查完。此前PDF skill已读，只有获得完整且可验证的文档后才允许按其流程解析。此不同策略在首个probe即获得清晰终态，不重启旧24次作业，不消耗剩余14次额度来重复不支持的请求。

## 交付与回读验证

`scripts/contacts/public_document_fetch.py` 提供 `fetch_public_document`，不含网络实现或文件写入；注入resolver/transport/capture可复用。请求顺序、Content-Range、长度、跨块total、ETag/Last-Modified、逐响应/逐块SHA、URL、公网DNS、严格TLS参数、robots、接收字节、请求数和deadline有明确拒绝门。Range200和partial永远不能拼接为206块；缺版本validator的多块即使全收齐仍 `rawProofReady=false`。最终响应晚于deadline也不得完成证明。

OBSERVED：当前13项定向测试通过，完整contacts套件通过；精确数量、命令与退出状态见[定向日志](./nola-document-resume-20261211.targeted.txt)、[完整日志](./nola-document-resume-20261211.contacts.txt)及[验证JSON](./nola-document-resume-20261211.verification.json)。测试覆盖忽略Range、错start/end/total/length、变化的版本、真实IncompleteRead片段、401/403/429/302、robots拒、私有DNS、URL变化、请求/字节/deadline预算、未可信前缀、缺validator和不得重复计算已收字节。

安全本地重放：`PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nola-document-resume-20261211.verify.py`，exit0。该验证不发HTTP，核对2次真实终态/真实200、存储hash、partial-only hash、无整件hash、旧字节不改、65KiB前缀一致、mode0600/0700、源码/安全证据不含实际文档URL。当前在线harness存在运行目录即拒绝再次执行。

Root 负责审查/汇合、唯一台账及本地commit；本包未执行DB、Git、分支、push、付费调用、外联或联系人发布。未闭合owner Root / Discovery contact owner：政府附件仍不能作为已完成原件检索证据；继续依照既有原始角色与固定外部渠道补缺，不把原件/AI检索标记已穷尽。若今后另有合法可读完整原件，须新授权/新预算和独立证据，不重复当前失败路径。
