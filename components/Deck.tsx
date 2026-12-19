import {
  ArrowDownRight,
  ArrowRight,
  CheckCheck,
  FileSearch,
  Files,
  PenLine,
  Search,
  Waypoints,
} from "lucide-react";
import s from "./Deck.module.css";

const chapters = [
  ["Business Plan", "生成AIを活用した業務効率化SaaS"],
  ["Market challenge", "提案書を作る前に、営業の時間が消えている"],
  ["Our solution", "提案の準備を、ひとつのワークフローに"],
  ["Customer impact", "提案書の作成時間を1件あたり42分短縮"],
  ["Sales performance", "売上高は13億円、前年比130%に成長"],
  ["Roadmap", "次の成長は、営業部門から全社への展開"],
];

function Brand() {
  return (
    <div className={s.brand}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path fill="#3055f6" d="M0 30 11 7Q13 3 17 3H36L31 13H19L11 30Z" />
        <path fill="#67afff" d="M14 30 21 16H31L26 26Q24 30 20 30Z" />
      </svg>
      FlowPilot
    </div>
  );
}

function Process({ solution }: { solution: boolean }) {
  const steps = solution
    ? ([
        [
          FileSearch,
          "集める",
          "商談メモから顧客の課題を抽出し、関連事例を検索。",
        ],
        [
          PenLine,
          "下書きする",
          "生成AIが事例と料金表をもとに提案の初稿を作成。",
        ],
        [
          CheckCheck,
          "確かめる",
          "担当者が引用元と照合し、提案内容を最終承認。",
        ],
      ] as const)
    : ([
        [
          Search,
          "情報が見つからない",
          "顧客の要望や商談履歴が複数のツールに散在。",
        ],
        [
          Files,
          "転記が繰り返される",
          "過去の提案書から事例や料金表を手作業でコピー。",
        ],
        [
          Waypoints,
          "確認が属人化する",
          "経験豊富な担当者に内容の確認が集中し、提案が遅延。",
        ],
      ] as const);
  return (
    <div className={s.steps}>
      {steps.map(([Icon, title, desc], i) => (
        <div key={title}>
          <Icon className={s.symbol} strokeWidth={1.65} />
          {i < 2 && <ArrowRight className={s.arrow} strokeWidth={1.4} />}
          <h3>{title}</h3>
          <p>{desc}</p>
        </div>
      ))}
    </div>
  );
}

function Impact() {
  return (
    <div className={s.chart}>
      <div>
        <h3>業務時間削減率</h3>
        <strong>
          42<small>%</small>
        </strong>
        <p>
          削減した時間を、顧客との
          <br />
          対話や提案の改善に活用。
        </p>
      </div>
      <div className={s.bars}>
        導入前
        <div>100 分</div>
        導入後
        <div style={{ width: "58%" }}>58 分</div>
      </div>
    </div>
  );
}

function Sales() {
  return (
    <div className={s.chart}>
      <div>
        <h3>2026年度 売上高</h3>
        <strong>
          13<small>億円</small>
        </strong>
        <div className={s.ratio}>
          前年比 <b>130%</b>
        </div>
      </div>
      <div className={s.plot}>
        {[10, 13].map((value, i) => (
          <div key={value}>
            <b>{value} 億円</b>
            <span style={{ height: value + "cqw" }} />
            {2025 + i}年度
          </div>
        ))}
      </div>
    </div>
  );
}

function Roadmap() {
  return (
    <div className={s.plan}>
      {[
        [
          "2027 Q1",
          "営業での定着",
          "業界別の提案テンプレートを拡充し、初回利用を支援。",
        ],
        [
          "2027 Q2",
          "隣接部門に拡大",
          "顧客サポート向けに、回答案の作成機能を追加。",
        ],
        [
          "2027 H2",
          "全社導入を支援",
          "管理者向けに、部署ごとの利用状況と削減時間を可視化。",
        ],
      ].map(([date, title, desc]) => (
        <div key={date}>
          <b>{date}</b>
          <h3>{title}</h3>
          <p>{desc}</p>
        </div>
      ))}
    </div>
  );
}

export default function Deck({ index }: { index: number }) {
  const [label, title] = chapters[index];
  return (
    <div
      className={s.deck}
      role="group"
      aria-label={`スライド${index + 1}／6　${title}`}
    >
      {index === 0 ? (
        <div className={s.cover}>
          <Brand />
          <div className={s.tag}>
            BUSINESS PLAN <span>/</span> 2026
          </div>
          <h1>
            生成AIを活用した
            <br />
            業務効率化SaaS
          </h1>
          <p>2026年度 事業計画</p>
          <div className={s.org}>株式会社フローパイロット</div>
        </div>
      ) : (
        <div className={s.page}>
          <div className={s.heading}>
            <span>
              0{index + 1}　/　{label}
            </span>
            <Brand />
          </div>
          <h2>{title}</h2>
          {index === 1 && <Process solution={false} />}
          {index === 2 && <Process solution />}
          {index === 3 && <Impact />}
          {index === 4 && <Sales />}
          {index === 5 && <Roadmap />}
          <div className={s.footer}>
            {index === 1 && <>顧客への提案に使う時間を、どう取り戻すか。</>}
            {index === 2 && (
              <>
                FlowPilot　<span>生成AI × 社内データ × 人による承認</span>
              </>
            )}
            {index === 3 && (
              <>
                <ArrowDownRight />
                100 分 → 58 分 <span>導入前後の平均作成時間（自社調査）</span>
              </>
            )}
            {index === 4 && (
              <>
                導入企業数　<b>350社</b>{" "}
                <span>
                  顧客継続率　<b>96%</b>
                </span>
              </>
            )}
            {index === 5 && (
              <>
                2027年度末の目標{" "}
                <span>
                  導入企業数　<b>500社</b>
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
