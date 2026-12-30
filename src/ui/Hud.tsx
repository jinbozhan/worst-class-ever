import type { Caption } from '../view/captions.ts';
import type { HudView, StudentHudView } from '../view/project.ts';
import { ActionBar } from './ActionBar.tsx';
import { captionText } from './captionText.ts';
import { Bar, TopBar } from './parts.tsx';
import { rankLabel, statusFor, strings } from './strings.ts';
import { TeacherHud } from './TeacherHud.tsx';

interface Props {
  hud: HudView;
  notice: string | null;
  tip: string | null;
  captions: readonly Caption[];
  touch: boolean;
}

export function Hud({ hud, notice, tip, captions, touch }: Props) {
  return (
    <>
      {hud.side === 'teacher' ? (
        <TeacherHud hud={hud} notice={notice} touch={touch} />
      ) : (
        <StudentHud hud={hud} notice={notice} />
      )}
      {!touch && <ActionBar hud={hud} pad={null} />}
      <div className="guide">
        {tip && (
          <p className="tip">
            {strings.tip}：{tip}
          </p>
        )}
        {captions.map((c) => {
          const text = captionText(c);
          return text && <p key={c.kind}>{text}</p>;
        })}
      </div>
    </>
  );
}

function StudentHud({ hud, notice }: { hud: StudentHudView; notice: string | null }) {
  const { interaction } = hud;
  const status = statusFor(hud);
  return (
    <div className="hud">
      <div className="danger" style={{ opacity: hud.suspicion }} />
      <TopBar hud={hud} />
      <Bar label={strings.suspicion} value={hud.suspicion} tone="alert" />
      <ol className="ranking" aria-label={strings.ranking}>
        {hud.ranking.map((r) => (
          <li key={r.id} className={r.isSelf ? 'me' : ''}>
            <span>{rankLabel(r)}</span>
            <b>{r.points}</b>
          </li>
        ))}
      </ol>
      <div className={`dot ${interaction ? 'aimed' : ''}`} />
      <div className="bottom">
        {notice && <p className="notice">{notice}</p>}
        {status && <p>{status}</p>}
        {hud.noteProgress > 0 && <Bar label={strings.passing} value={hud.noteProgress} />}
        {interaction !== null && interaction.progress > 0 && (
          <Bar label={strings.progress} value={interaction.progress} />
        )}
      </div>
    </div>
  );
}
