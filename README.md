# claude-mods

我的 Claude Code mods。

## usage-meter

在輸入框上方顯示一行用量，狀態列也會同步顯示：

```
ctx 31% ▬▬▬───   5h 8% ▬────   wk 1% ─────
```

- **ctx**：context 用量，分母是自動壓縮門檻（與 App 的「背景資訊」相同）
- **5h**：5 小時 session 用量
- **wk**：每週用量
- 70% 以下綠色、70–89% 黃色、90% 以上紅色
- `/usage-meter` 開啟詳細面板（含重置時間）

5h 與 wk 只在訂閱方案下才有數字，送出第一則訊息後出現。

### 安裝

在 Claude Code 終端機的輸入框：

```
/plugin install usage-meter --marketplace JiaMauJian/claude-mods
```

從 shell：

```bash
claude plugin install usage-meter --marketplace JiaMauJian/claude-mods
```

桌面 App（`/plugin` 無法使用時）：點輸入框旁的 **+** → Plugins → Add marketplace，輸入 `JiaMauJian/claude-mods`，再 Add plugin。
