import styles from "./inspector.module.css";

export const metadata = { title: "KRDS Guide — UCS Creative Service" };

const parts = [
  ["c-blue", "Style", "스타일", "색상, 타이포그래피, 간격, 아이콘처럼 화면을 이루는 기본 단위입니다."],
  ["c-green", "Component", "컴포넌트", "버튼, 입력창, 탭, 모달처럼 여러 화면에서 반복해 쓰는 부품입니다."],
  ["c-orange", "Pattern", "패턴", "로그인, 검색, 신청처럼 여러 서비스에 공통으로 나오는 흐름입니다."],
  ["c-yellow", "Accessibility", "접근성", "누구나 같은 정보를 얻고 같은 기능을 쓸 수 있도록 지켜야 할 기준입니다."],
];
const rules = [
  ["시작 전 범위 정하기", "발주처가 KRDS 적용을 요구하는지, 전체를 적용할지 일부만 적용할지 먼저 정합니다."],
  ["토큰부터 맞추기", "색상, 글꼴, 간격 값을 KRDS 기준으로 먼저 정하고 그 값으로 시안을 만듭니다."],
  ["있는 컴포넌트 먼저", "새로 그리기 전에 KRDS 컴포넌트로 해결되는지 확인합니다."],
  ["바꾼 것은 기록하기", "기관 요구로 컴포넌트를 바꿀 때는 이유와 달라진 점을 적어 퍼블리셔와 공유합니다."],
  ["접근성은 시안부터", "명도 대비, 키보드 이동, 대체 텍스트를 시안 단계부터 함께 확인합니다."],
  ["디자인과 코드는 같은 이름", "디자인 파일과 퍼블리싱 코드의 컴포넌트 이름을 맞춰 전달합니다."],
];

export default function KrdsPage() {
  return (
    <>
      <iframe
        title="KRDS Inspector"
        src="/ucs/krds/inspector/index.html"
        className={styles.inspector}
      />
      {/* <details className={styles.guide}>
        <summary>UCS의 KRDS 적용 가이드</summary>
        <p>KRDS(Korea Design System)는 정부 디지털 서비스를 위한 디자인 시스템입니다. UCS가 공공 프로젝트에 적용하는 기준을 정리했습니다.</p>
      <section className="kr-sec">
        <h3 className="kr-h"><small>01</small>KRDS 구성</h3>
        <ul className="kr-parts">
          {parts.map(([color, name, title, description]) => (
            <li key={name} className={color}>
              <b>{name}</b>
              <strong>{title}</strong>
              <p>{description}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="kr-sec">
        <h3 className="kr-h"><small>02</small>UCS 적용 기준</h3>
        <ol className="kr-rules">
          {rules.map(([title, description]) => (
            <li key={title}><strong>{title}</strong><p>{description}</p></li>
          ))}
        </ol>
      </section>
      <section className="kr-sec">
        <h3 className="kr-h"><small>03</small>자료</h3>
        <div className="kr-links">
          <a className="pill-btn" href="https://www.krds.go.kr/" target="_blank" rel="noopener">
            KRDS 공식 사이트 ↗
          </a>
        </div>
      </section>
      </details> */}
    </>
  );
}
