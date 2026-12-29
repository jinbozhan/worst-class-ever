import type { TeacherHudView } from '../view/project.ts';
import type { SideProps } from './Hud.tsx';
import { Bar, Clock } from './parts.tsx';
import { strings, teacherHint, teacherTools } from './strings.ts';

export function TeacherHud({ hud, notice, touch }: SideProps<TeacherHudView>) {
  return (
    <div className="hud">
      {hud.blind && <div className="blind" />}
      <div className="top">
        <Clock sec={hud.timeLeft} />
        <span data-testid="score">
          {strings.studentScore} {hud.score} / {hud.targetScore}
        </span>
        <span>
          {strings.arrests} {hud.arrests}
        </span>
      </div>
      <Bar label={strings.stamina} value={hud.stamina} />
      <div className="cctv">{strings.cctv}</div>
      {!touch && (
        <ul className="items">
          {teacherTools(hud).map(({ id, label, ready }) => (
            <li key={id} data-testid={id} className={ready ? '' : 'empty'}>
              {label}
            </li>
          ))}
        </ul>
      )}
      <div className="dot" />
      <div className="bottom">
        {notice && <p className="notice">{notice}</p>}
        {hud.writing ? (
          <Bar label={strings.writing} value={hud.boardProgress} />
        ) : (
          <p className={hud.boardDue < 10 ? 'urgent' : ''}>
            {strings.boardDue} {Math.ceil(hud.boardDue)} {strings.secondsLeft}
          </p>
        )}
        <p className="controls">{teacherHint(hud, touch)}</p>
      </div>
    </div>
  );
}
