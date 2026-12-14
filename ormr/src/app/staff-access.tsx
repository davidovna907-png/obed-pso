import React,{useState} from "react";

export type Invitation={token:string;email:string};

function invitationFrom(url:URL):Invitation|null {
  if(url.origin!==location.origin)return null;
  const params=new URLSearchParams(url.hash.slice(1).replace(/&amp;/gi,"&"));
  const token=params.get("invite");
  if(!token||!/^[-\w]{43}$/.test(token))return null;
  return {token,email:params.get("email")?.trim()||""};
}

export function readInvitation():Invitation|null {
  if(!location.hash.includes("invite="))return null;
  const invitation=invitationFrom(new URL(location.href));
  history.replaceState(null,"",location.pathname+location.search);
  return invitation??{token:"",email:""};
}

export function StaffAccess({invitation}:{invitation?:Invitation|null}){
  const [activate,setActivate]=useState(Boolean(invitation));
  const [invite,setInvite]=useState(invitation);
  const [email,setEmail]=useState(invitation?.email??"");
  const [password,setPassword]=useState("");
  const [reveal,setReveal]=useState(false);
  const [message,setMessage]=useState(invitation&&!invitation.token?"Ссылка неполная. Скопируйте её целиком из письма.":"");
  const [busy,setBusy]=useState(false);
  const needsLink=activate&&!invite?.token;

  function switchMode(first:boolean){
    setActivate(first);
    setPassword("");
    setReveal(false);
    setMessage("");
  }

  function useLink(text:string){
    try{
      const parsed=invitationFrom(new URL(text.trim()));
      if(parsed){
        setInvite(parsed);
        setEmail(parsed.email);
        setMessage("");
        return;
      }
    }catch{/* A partial link is not a URL yet. */}
    setMessage(text?"Скопируйте личную ссылку полностью из письма «Личное приглашение в Журнал ОРМР».":"");
  }

  async function submit(event:React.FormEvent){
    event.preventDefault();
    if(busy||needsLink)return;
    setBusy(true);setMessage("");
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      const r=await fetch("/api/staff-login",{method:"POST",credentials:"same-origin",cache:"no-store",signal:controller.signal,headers:{"content-type":"application/json"},
        body:JSON.stringify({email,password,action:activate?"activate":"login",...(activate?{invite:invite?.token}:{})})});
      if(!r.headers.get("content-type")?.includes("application/json")){
        const ray=r.headers.get("cf-ray");
        setMessage(r.status===403?"Сайт отклонил запрос. Передайте администратору время ошибки"+(ray?" и Ray ID "+ray: " и снимок экрана")+".":"Журнал временно недоступен. Повторите позже.");
        return;
      }
      const data=await r.json() as {ok?:boolean;error?:string};
      if(!r.ok||data.ok!==true){
        if(r.status===409)switchMode(false);
        setMessage(data.error||"Не удалось войти. Проверьте подключение и попробуйте ещё раз.");
        return;
      }
      switchMode(false);
      setInvite(null);
      const verified=await fetch("/api/archive?profile=1",{cache:"no-store",credentials:"same-origin",signal:controller.signal});
      if(!verified.ok){setMessage("Браузер не сохранил вход. Откройте журнал в Safari или Chrome и войдите с паролем.");return;}
      location.replace("/journal");
    }catch{setMessage("Связь прервалась. Проверьте интернет. Если уже создали пароль, выберите «Войти с паролем».");}
    finally{clearTimeout(timer);setBusy(false);}
  }
  return <main className="access-screen">
    <header className="access-brand"><img alt="" width="42" height="42" src="/runner-180.png?v=23"/> Журнал ОРМР</header>
    <section className="access-card" aria-labelledby="access-title">
      <h1 id="access-title">{activate?"Первый вход":"Вход в журнал"}</h1>
      <div className="access-modes">
        <button type="button" aria-pressed={!activate} disabled={busy} onClick={()=>switchMode(false)}>Войти с паролем</button>
        <button type="button" aria-pressed={activate} disabled={busy} onClick={()=>switchMode(true)}>Первый вход</button>
      </div>
      {needsLink?<div className="invite-help">
        <p>Откройте письмо «Личное приглашение в Журнал ОРМР». Нажмите и удерживайте ссылку, выберите «Скопировать», затем вставьте её сюда.</p>
        <label htmlFor="personal-link">Личная ссылка из письма</label>
        <input id="personal-link" type="password" autoComplete="off" placeholder="Вставьте ссылку" onChange={e=>useLink(e.target.value)}/>
        {message&&<p role="alert">{message}</p>}
      </div>:<form onSubmit={submit}>
        <label htmlFor="journal-email">Электронная почта</label>
        <input id="journal-email" type="email" required autoCapitalize="none" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/>
        <label htmlFor="journal-password">{activate?"Придумайте пароль":"Пароль журнала"}</label>
        <div className="password-row">
          <input id="journal-password" type={reveal?"text":"password"} autoComplete={activate?"new-password":"current-password"} minLength={activate?15:1} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/>
          <button type="button" aria-label={reveal?"Скрыть пароль":"Показать пароль"} onClick={()=>setReveal(!reveal)}>{reveal?"Скрыть":"Показать"}</button>
        </div>
        {activate&&<small>От 15 символов. Подойдёт фраза из нескольких слов.</small>}
        {message&&<p role="alert">{message}</p>}
        <button className="save" disabled={busy}>{busy?"Открываем…":activate?"Сохранить пароль и войти":"Войти"}</button>
      </form>}
      {activate&&invite?.token&&<button type="button" className="access-link" onClick={()=>{setInvite(null);switchMode(true);}}>Другая ссылка</button>}
      {!activate&&<a className="access-link" href="/signin-with-chatgpt?return_to=%2Fjournal" target="_top">Войти через ChatGPT</a>}
    </section>
  </main>;
}
