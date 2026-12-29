import type { Caption } from '../view/captions.ts';
import type { HudView, StudentHudView } from '../view/project.ts';
import { captionText } from './captionText.ts';
import { Bar, Clock } from './parts.tsx';
import { controlsFor, ITEMS, mateLabel, promptFor, strings } from './strings.ts';
import { TeacherHud } from './TeacherHud.tsx';

interface Common {
  notice: string | null;
  tip: string | null;
  captions: readonly Caption[];
}

export function Hud({ hud, notice, tip, captions }: Common & { hud: HudView }) {
  return (
    <>
      {hud.side === 'teacher' ? (
        <TeacherHud hud={hud} notice={notice} />
      ) : (
        <StudentHud hud={hud} notice={notice} />
      )}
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
  return (
    <div className="hud">
      <div className="danger" style={{ opacity: hud.suspicion }} />
      <div className="top">
        <Clock sec={hud.timeLeft} />
        <span data-testid="score">
          {hud.score} / {hud.targetScore}
        </span>
        <span>
          {strings.caught} {hud.caught} / {hud.maxCaught}
        </span>
        {hud.music && <span>{strings.music}</span>}
      </div>
      <Bar label={strings.suspicion} value={hud.suspicion} tone="alert" />
      <ul className="squad">
        {hud.squad.map((m, i) => (
          <li key={m.id} className={m.controlled ? 'me' : ''}>
            {mateLabel(i, m.body)} {m.controlled && `（${strings.you}）`}
            <i style={{ width: `${m.suspicion * 100}%` }} />
          </li>
        ))}
      </ul>
      <ul className="items">
        {ITEMS.map(({ id, key, name }) => (
          <li key={id} className={hud.items[id] === 0 ? 'empty' : ''}>
            {key} {name} × <span data-testid={id}>{hud.items[id]}</span>
          </li>
        ))}
      </ul>
      {hud.notesLeft > 0 && (
        <p className={`note ${hud.canPassNote ? '' : 'empty'}`}>
          {strings.note} × {hud.notesLeft}
        </p>
      )}
      <div className="dot" />
      <div className="bottom">
        {notice && <p className="notice">{notice}</p>}
        {hud.detentionLeft !== null && (
          <p>
            {strings.detention} {Math.ceil(hud.detentionLeft)} {strings.seconds}
          </p>
        )}
        {hud.hiddenSec > 0 && (
          <p>
            {strings.hidden} {Math.ceil(hud.hiddenSec)}
          </p>
        )}
        {hud.noteProgress > 0 && <Bar label={strings.passing} value={hud.noteProgress} />}
        {interaction && <Bar label={promptFor(interaction)} value={interaction.progress} />}
        <p className="controls">{controlsFor(hud)}</p>
      </div>
    </div>
  );
}
