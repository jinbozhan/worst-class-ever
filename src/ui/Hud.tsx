import type { Caption } from '../view/captions.ts';
import type { HudView, StudentHudView } from '../view/project.ts';
import { captionText } from './captionText.ts';
import { Bar, Clock } from './parts.tsx';
import { controlsFor, ITEMS, mateLabel, promptFor, strings, verbFor } from './strings.ts';
import { TeacherHud } from './TeacherHud.tsx';

interface Common {
  notice: string | null;
  tip: string | null;
  captions: readonly Caption[];
  touch: boolean;
}

export interface SideProps<H> {
  hud: H;
  notice: string | null;
  touch: boolean;
}

export function Hud({ hud, notice, tip, captions, touch }: Common & { hud: HudView }) {
  return (
    <>
      {hud.side === 'teacher' ? (
        <TeacherHud hud={hud} notice={notice} touch={touch} />
      ) : (
        <StudentHud hud={hud} notice={notice} touch={touch} />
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

function StudentHud({ hud, notice, touch }: SideProps<StudentHudView>) {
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
      {!touch && <Inventory hud={hud} />}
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
        {interaction && (
          <Bar
            label={touch ? verbFor(interaction) : promptFor(interaction)}
            value={interaction.progress}
          />
        )}
        {!touch && <p className="controls">{controlsFor(hud)}</p>}
      </div>
    </div>
  );
}

/** 触屏上由道具按钮代替。 */
function Inventory({ hud }: { hud: StudentHudView }) {
  return (
    <>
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
    </>
  );
}
