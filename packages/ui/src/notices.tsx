import { api, refresh, useRows } from '@buildsphere/data';
import { day } from './format';
import { Btn, Head } from './kit';
/** What happened that this person should know about. */
export function Notifications() {
  const list = useRows('notices');
  const fresh = list.filter((n) => n.status === 'Unread');
  const read = async (ids?: string[]) => {
    await api('POST', '/notifications/read', ids ? { ids } : {});
    refresh();
  };
  return (
    <>
      <Head title="Notifications" sub={fresh.length ? `${fresh.length} new` : 'You have read everything'}>
        <Btn disabled={!fresh.length} onClick={() => read()}>
          Mark all as read
        </Btn>
      </Head>
      {list.length ? (
        <div className="pane">
          {list.map((n) => (
            <div
              key={n._id}
              className="row between wrap"
              style={{
                padding: '14px 16px',
                borderBottom: '1px solid #dfe5e3',
                background: n.status === 'Unread' ? 'var(--wash)' : undefined,
              }}
            >
              <div>
                <b>{n.title}</b>
                {n.detail && <p>{n.detail}</p>}
                <span className="small muted">
                  {day(n.date)}, {n.time}
                </span>
              </div>
              {n.status === 'Unread' && <Btn onClick={() => read([n._id])}>Mark as read</Btn>}
            </div>
          ))}
        </div>
      ) : (
        <div className="pane empty">
          <b>No notifications yet</b>
          <p>Approvals and replies will show here.</p>
        </div>
      )}
    </>
  );
}
