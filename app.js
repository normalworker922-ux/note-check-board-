"use strict";

const STORAGE_KEY = "note-free-check-board-v1";

const CHECKS = [
  {
    id: "audience",
    title: "誰向けかが分かる",
    desc: "無料部分の早い段階で「どんな人向けか」が読めますか。",
    fix: "冒頭近くに「〜な人向け」の一文を足す",
    hint: (s) => matchHint(s.free, /(向け|な人|の方|している人|したい人)/, "「〜な人／向け」らしい表現が見つかりました", "「〜な人向け」の表現が見当たりません"),
  },
  {
    id: "empathy",
    title: "悩みへの共感がある",
    desc: "読者の悩みや困りごとに触れていますか。",
    fix: "読者が困っている場面を1つ具体的に書く",
    hint: (s) => matchHint(s.free, /(悩|困|つら|不安|続かない|分からない|わからない|できない|面倒|しんど)/, "悩みに触れる言葉が見つかりました", "悩みに触れる言葉が見当たりません"),
  },
  {
    id: "benefit",
    title: "読むと得られることが分かる",
    desc: "読んだあと何ができる／分かるようになるかが書かれていますか。",
    fix: "「読むと〜できる／分かる」を具体的に書く",
    hint: (s) => matchHint(s.free, /(できる|分かる|わかる|得られる|身につく|手順|やり方|方法)/, "得られることに触れる言葉が見つかりました", "得られることに触れる言葉が見当たりません"),
  },
  {
    id: "evidence",
    title: "書ける根拠（経験・数字）がある",
    desc: "自分の経験や数字など、なぜ自分が書けるかが示されていますか。数字は正直な実績だけを書きましょう。",
    fix: "自分の経験・期間・数字を正直な範囲で1つ足す（捏造しない）",
    hint: (s) => matchHint(s.free, /(\d|実際に|私は|自分は|経験)/, "数字または経験らしい表現が見つかりました", "数字・経験らしい表現が見当たりません"),
  },
  {
    id: "paid-preview",
    title: "有料部分で読めることが案内されている",
    desc: "無料部分の終わりで、有料部分に何が書いてあるかが分かりますか。",
    fix: "無料部分の最後に「有料部分では〜」の案内を足す",
    hint: (s) => matchHint(s.free, /(有料部分|この先|続き|購入|以降で|後半で)/, "有料部分への案内らしい表現が見つかりました", "有料部分への案内が見当たりません"),
  },
  {
    id: "not-too-much",
    title: "答えを出し過ぎていない",
    desc: "無料部分だけで用が済んでしまい、有料部分を読む理由が消えていませんか。逆に、出し惜しみで中身が想像できない状態も避けましょう。",
    fix: "無料部分は「考え方と一部」、有料部分は「手順・テンプレ・具体例」に分ける",
    hint: (s) => {
      const n = charCount(s.free);
      if (n === 0) return { ok: false, text: "無料部分が未入力です" };
      return { ok: true, text: "自動判定できません。無料部分だけで完結していないか自分で確認してください" };
    },
  },
  {
    id: "headings-exist",
    title: "目次（見出し一覧）がある",
    desc: "見出しが3つ以上あり、有料部分の構成が購入前に分かりますか。",
    fix: "見出しを3つ以上に分け、目次として見せる",
    hint: (s) => {
      const n = headingLines(s.headings).length;
      return n >= 3
        ? { ok: true, text: `見出しが${n}個あります` }
        : { ok: false, text: `見出しは${n}個です（目安：3個以上）` };
    },
  },
  {
    id: "headings-specific",
    title: "見出しが具体的",
    desc: "見出しだけで「何が書いてあるか」が想像できますか。「まとめ」だけのような見出しが多くないですか。",
    fix: "見出しに具体的な内容・数字・手順の段階を入れる",
    hint: (s) => {
      const lines = headingLines(s.headings);
      if (lines.length === 0) return { ok: false, text: "見出しが未入力です" };
      const vague = lines.filter((l) => /^(まとめ|はじめに|おわりに|結論|概要)$/.test(l.trim())).length;
      const avg = lines.reduce((a, l) => a + l.length, 0) / lines.length;
      if (vague >= Math.ceil(lines.length / 2)) return { ok: false, text: "抽象的な見出しが多いようです" };
      return avg >= 8
        ? { ok: true, text: `見出しの平均は約${Math.round(avg)}字です` }
        : { ok: false, text: `見出しの平均は約${Math.round(avg)}字です（短めかもしれません）` };
    },
  },
  {
    id: "length",
    title: "無料部分の字数が十分",
    desc: "無料部分が短すぎて中身が判断できない状態になっていませんか（目安：800字以上）。長ければ良いわけではありません。",
    fix: "共感・得られること・根拠のどれかを書き足す",
    hint: (s) => {
      const n = charCount(s.free);
      return n >= 800
        ? { ok: true, text: `無料部分は${n.toLocaleString()}字です` }
        : { ok: false, text: `無料部分は${n.toLocaleString()}字です（目安：800字以上）` };
    },
  },
  {
    id: "title-specific",
    title: "タイトルが具体的",
    desc: "タイトルに数字や具体的な対象・成果が入っていますか。",
    fix: "タイトルに数字・対象・得られることを1つ入れる",
    hint: (s) => {
      if (!s.title.trim()) return { ok: false, text: "タイトルが未入力です" };
      return /\d/.test(s.title)
        ? { ok: true, text: "タイトルに数字が入っています" }
        : { ok: false, text: "タイトルに数字がありません（必須ではありません）" };
    },
  },
  {
    id: "extras",
    title: "付属物・使い方が明記されている",
    desc: "シートやテンプレートが付く場合、そのことと使い方が無料部分で分かりますか。付属物がない場合はチェックして問題ありません。",
    fix: "付属物の有無と使い方を無料部分に書く",
    hint: (s) => matchHint(s.free, /(シート|テンプレ|チェックリスト|付属|ダウンロード|コピーして)/, "付属物らしい表現が見つかりました", "付属物の表現が見当たりません（無い場合はそのままでOK）"),
  },
  {
    id: "ai-disclosure",
    title: "AI利用の開示を確認した",
    desc: "AIを使って書いた・作った部分がある場合、noteのルールや自分の方針に沿って開示が必要か確認しましたか。使っていない場合もチェックして問題ありません。",
    fix: "AIを使った範囲を確認し、必要な開示文を足す",
    hint: (s) => matchHint(s.free, /(AI|人工知能)/, "AIに触れる表現が見つかりました。開示として十分か確認してください", "AIに触れる表現が見当たりません（使っていない場合はそのままでOK）"),
  },
];

const SAMPLE = {
  title: "副業の収入・経費を1枚で記録するシート｜『20万円』の判定材料をそろえるために",
  price: "500",
  free: [
    "※これはサンプル文です。自分の記事の無料部分に置き換えてください。",
    "副業を始めたものの、収入と経費の記録がバラバラで、確定申告が必要かどうかも分からない。そんな状態の人向けの記事です。給与以外の所得が20万円を超えると確定申告が必要になる、という話は聞いたことがあっても、自分の場合はいくらなのかを即答できない人は多いと思います。",
    "私自身、記録を後回しにして、年末に領収書や振込履歴を探し回るのが不安でした。実際に3か月、1枚のシートに収入と経費を記録してみたところ、月ごとの合計と年間の見通しがすぐ分かるようになり、記録にかかる時間も月10分ほどに収まりました。",
    "この記事を読むと、収入・経費を1枚で記録する手順と、給与以外の所得が20万円を超えるかどうかを判定する材料のそろえ方が分かります。会計ソフトを契約する前に、まず自分の件数と金額の規模を把握したい人にも向いています。",
    "なお、この記事は税務の判定をするものではありません。申告が必要かどうかの最終判断は、国税庁の案内や税理士への相談で確認してください。ここで扱うのは、あくまで判定に必要な数字をそろえるための記録の仕組みです。",
    "記録が続かない一番の理由は、項目が多すぎて入力が面倒になることです。このシートでは、日付・内容・金額・区分の4つだけに絞り、迷ったらメモ欄に残して月末にまとめて確認する形にしました。完璧な帳簿を目指すのではなく、後から判定材料として使える最低限を、無理なく積み上げるための設計です。",
    "有料部分では、記録シートの使い方（コピーして使える表つき）と、よくある記録漏れのチェックリスト、そして月末に5分で見直す手順を書いています。無料部分で考え方を確認して、必要だと思ったら続きを読んでください。すでに会計ソフトで記録できている人には不要な内容なので、その場合は購入しないでください。",
  ].join("\n\n"),
  headings: [
    "はじめに：記録が続かない理由",
    "記録シートの使い方（3ステップ）",
    "『20万円』の判定材料をそろえる",
    "よくある記録漏れチェックリスト",
  ].join("\n"),
  checks: {},
};

let state = loadState();

function defaultState() {
  return { title: "", price: "", free: "", headings: "", checks: {} };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed, checks: parsed.checks || {} };
  } catch {
    return defaultState();
  }
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* 保存できない環境では無視 */ }
}

function charCount(text) {
  return (text || "").replace(/\s/g, "").length;
}

function headingLines(text) {
  return (text || "").split("\n").map((l) => l.trim()).filter(Boolean);
}

function matchHint(text, regex, okText, warnText) {
  if (!text || !text.trim()) return { ok: false, text: "未入力のため判定できません" };
  return regex.test(text) ? { ok: true, text: okText } : { ok: false, text: warnText };
}

const el = (id) => document.getElementById(id);

function render() {
  el("f-title").value = state.title;
  el("f-price").value = state.price;
  el("f-free").value = state.free;
  el("f-headings").value = state.headings;
  renderCounts();
  renderChecks();
  renderPrompt();
}

function renderCounts() {
  el("free-count").textContent = `無料部分：${charCount(state.free).toLocaleString()}字（空白除く）`;
  el("headings-count").textContent = `見出し：${headingLines(state.headings).length}個`;
}

function renderChecks() {
  const list = el("check-list");
  list.innerHTML = "";
  let done = 0;
  for (const check of CHECKS) {
    const checked = !!state.checks[check.id];
    if (checked) done += 1;
    const hint = check.hint(state);
    const item = document.createElement("div");
    item.className = "check-item" + (checked ? " done" : "");

    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = checked;
    box.id = `chk-${check.id}`;
    box.addEventListener("change", () => {
      state.checks[check.id] = box.checked;
      saveState();
      renderChecks();
      renderPrompt();
    });

    const body = document.createElement("div");
    body.className = "check-body";
    const title = document.createElement("label");
    title.className = "check-title";
    title.htmlFor = box.id;
    title.textContent = check.title;
    const desc = document.createElement("div");
    desc.className = "check-desc";
    desc.textContent = check.desc;
    const hintEl = document.createElement("div");
    hintEl.className = "hint " + (hint.ok ? "ok" : "warn");
    hintEl.textContent = `自動ヒント：${hint.text}`;
    body.append(title, desc, hintEl);
    item.append(box, body);
    list.append(item);
  }
  el("score-text").textContent = `${done} / ${CHECKS.length} 確認済み`;
  el("progress-bar").style.width = `${(done / CHECKS.length) * 100}%`;
}

function buildPrompt() {
  const missing = CHECKS.filter((c) => !state.checks[c.id]);
  const lines = [];
  lines.push("note有料記事の無料部分と目次を、公開前に見直したいです。以下の不足項目だけを直す案をください。");
  lines.push("");
  lines.push("【守ってほしいこと】");
  lines.push("- 私の体験・実績・数字を捏造しない。足りない情報は［ ］で空欄にして、私が埋められる形にする");
  lines.push("- 売れる保証のような表現にしない");
  lines.push("- 無料部分で答えを出し過ぎず、有料部分を読む理由が残る分け方にする");
  lines.push("- 修正案は、そのまま貼れる文章で出す。理由は短く添える");
  lines.push("");
  lines.push("【不足項目】");
  if (missing.length === 0) {
    lines.push("（全項目チェック済みです。全体を通読して、気になる点があれば指摘してください）");
  } else {
    for (const c of missing) lines.push(`- ${c.title}：${c.fix}`);
  }
  lines.push("");
  lines.push(`【タイトル】${state.title || "（未入力）"}`);
  if (state.price) lines.push(`【価格】${state.price}円`);
  lines.push("");
  lines.push("【無料部分】");
  lines.push(state.free || "（未入力）");
  lines.push("");
  lines.push("【見出し一覧（目次）】");
  lines.push(state.headings || "（未入力）");
  return lines.join("\n");
}

function renderPrompt() {
  el("prompt-out").value = buildPrompt();
}

function bindInput(id, key) {
  el(id).addEventListener("input", (e) => {
    state[key] = e.target.value;
    saveState();
    renderCounts();
    renderChecks();
    renderPrompt();
  });
}

bindInput("f-title", "title");
bindInput("f-price", "price");
bindInput("f-free", "free");
bindInput("f-headings", "headings");

el("btn-sample").addEventListener("click", () => {
  if ((state.free || state.title) && !confirm("入力中の内容をサンプルで置き換えますか？")) return;
  state = { ...SAMPLE, checks: {} };
  saveState();
  render();
});

el("btn-clear").addEventListener("click", () => {
  if (!confirm("入力内容とチェックを全て消しますか？")) return;
  state = defaultState();
  saveState();
  render();
});

el("btn-copy-prompt").addEventListener("click", async () => {
  const text = el("prompt-out").value;
  try {
    await navigator.clipboard.writeText(text);
    el("copy-message").textContent = "コピーしました。普段使っているAIに貼ってください。";
  } catch {
    el("prompt-out").select();
    el("copy-message").textContent = "自動コピーできませんでした。選択したので手動でコピーしてください。";
  }
});

el("btn-export-json").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "note-free-check-board.json";
  a.click();
  URL.revokeObjectURL(url);
});

el("file-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    state = { ...defaultState(), ...parsed, checks: parsed.checks || {} };
    saveState();
    render();
  } catch {
    alert("JSONを読み込めませんでした。書き出したファイルか確認してください。");
  }
  e.target.value = "";
});

render();
