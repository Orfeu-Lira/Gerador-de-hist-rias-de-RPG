// Sessions loaded from the database must never be recreated after revocation.
// The marker is server-side session data, not a value supplied by the client.
module.exports = (Store, query) => class PostgresSessionStore extends Store {
  get(sid, cb) {
    query('SELECT sessao FROM public.sessoes WHERE sid=$1 AND expira_em>$2', [sid, Date.now()])
      .then(r => {
        const sessao = r.rows[0]?.sessao || null;
        if (sessao) sessao.__mesaPersistida = true;
        cb(null, sessao);
      }).catch(cb);
  }
  set(sid, sessao, cb) {
    const cookie = sessao.cookie || {};
    const agora = Date.now();
    const expira = cookie.expires ? new Date(cookie.expires).getTime() : agora + (cookie.originalMaxAge || 604800000);
    const existente = sessao.__mesaPersistida === true;
    sessao.__mesaPersistida = true;
    const sql = existente
      ? 'UPDATE public.sessoes SET sessao=$2::jsonb, expira_em=$3 WHERE sid=$1 AND expira_em>$4'
      : 'INSERT INTO public.sessoes(sid,sessao,expira_em) VALUES($1,$2::jsonb,$3) ON CONFLICT(sid) DO NOTHING';
    const params = [sid, JSON.stringify(sessao), expira];
    if (existente) params.push(agora);
    query(sql, params).then(r => {
      if (r.rowCount !== 1) {
        const erro = new Error('Sessão expirada, revogada ou indisponível.');
        erro.code = 'MESA_SESSION_UNAVAILABLE';
        throw erro;
      }
      if (cb) cb(null);
    }).catch(e => {
      if (!existente) delete sessao.__mesaPersistida;
      if (cb) cb(e);
    });
  }
  destroy(sid, cb) {
    query('DELETE FROM public.sessoes WHERE sid=$1', [sid]).then(() => cb && cb(null)).catch(e => cb && cb(e));
  }
  touch(sid, sessao, cb) {
    const cookie = sessao.cookie || {};
    const agora = Date.now();
    const expira = cookie.expires ? new Date(cookie.expires).getTime() : agora + (cookie.originalMaxAge || 604800000);
    query("UPDATE public.sessoes SET expira_em=$2, sessao=jsonb_set(sessao,'{cookie}',$3::jsonb,true) WHERE sid=$1 AND expira_em>$4",
      [sid, expira, JSON.stringify(cookie), agora]).then(() => cb && cb(null)).catch(e => cb && cb(e));
  }
};
