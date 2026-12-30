import type { TeacherHudView } from '../view/project.ts';
import { Bar, TopBar } from './parts.tsx';
import { strings, teacherHint } from './strings.ts';

interface Props {
  hud: TeacherHudView;
  notice: string | null;
  touch: boolean;
}

export function TeacherHud({ hud, notice, touch }: Props) {
  return (
    <div className="hud">
      <TopBar hud={hud} />
      <Bar label={strings.stamina} value={hud.stamina} />
      <div className="dot" />
      <div className="bottom">
        {notice && <p className="notice">{notice}</p>}
        {hud.writing ? (
          <Bar label={strings.writing} value={hud.boardProgress} />
        ) : (
          <p className={hud.boardDue < 10 ? 'urgent' : ''}>
            {strings.boardDue} {Math.ceil(hud.boardDue)} {strings.seconds}
          </p>
        )}
        <p className="controls">{teacherHint(hud, touch)}</p>
      </div>
    </div>
  );
}
