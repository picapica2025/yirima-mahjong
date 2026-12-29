"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { acceptRoomSnapshot, createSeatToken, requestRoom, type RoomCursor } from "../lib/room-sync";
import { preset, type Rules } from "../lib/variants";
import type { RoomView } from "../lib/game";
import { Hall, Lobby, customPayload } from "./hall";
import { Board } from "./board";

export default function Home({invited=false}:{invited?:boolean}) {
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState<RoomView | null>(null);
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [rules,setRules] = useState<Rules>(preset("riichi"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);
  const [connectionIssue, setConnectionIssue] = useState("");
  const cursor = useRef<RoomCursor>({ code: "", token: "", revision: -1 });
  const lastTick = useRef(0);
  const busyRequest = useRef(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("room")?.trim().toUpperCase() ?? "";
    if (code && !/^[A-Z0-9]{6}$/.test(code)) {
      setError("房號應為六位英文字母或數字");
      setReady(true);
      return;
    }
    let savedToken="";
    try {
      if(code)savedToken=localStorage.getItem(`yique-riichi:${code}`)??"";
    }catch{
      setError("瀏覽器阻擋了網站儲存，請先允許這個網站記住座位。");
      setReady(true);
      return;
    }
    cursor.current = { code, token: savedToken, revision: -1 };
    setRoomCode(code);
    setToken(savedToken);
    setReady(true);
  }, []);

  const fetchRoom = useCallback(async (code: string, currentToken: string, signal: AbortSignal, quiet = false) => {
    const isCurrent = () => !signal.aborted && cursor.current.code === code && cursor.current.token === currentToken;
    try {
      const { response, data } = await requestRoom<{ room?: RoomView; error?: string; revision?: number }>(`/api/rooms/${encodeURIComponent(code)}`, { cache: "no-store", signal, headers:{"X-Mahjong-Seat":currentToken} });
      if (!isCurrent()) return false;
      if (response.status === 404) {
        setError(data.error ?? "找不到這個房間");
        return false;
      }
      if (!response.ok || !data.room) throw new Error(data.error ?? "讀取房間失敗");
      setConnectionIssue("");
      if (!acceptRoomSnapshot(cursor.current, code, currentToken, data.revision ?? 0)) return true;
      setRoom(data.room);
      if (!quiet) setError("");
      if ((data.room.game?.needsTick || (data.room.game?.phase === "claim" && data.room.game.claimDeadline && Date.now() >= data.room.game.claimDeadline)) && currentToken && !busyRequest.current && Date.now() - lastTick.current > 800) {
        lastTick.current = Date.now();
        await requestRoom(`/api/rooms/${code}`, { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "action", token: currentToken, action: { type: "tick" } }) });
      }
    } catch {
      if (!isCurrent()) return false;
      setConnectionIssue("連線中斷，正在重試。原本的座位會保留。");
    }
    return true;
  }, []);

  useEffect(() => {
    if (!ready || !roomCode) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const poll = async (quiet = false) => {
      const keepPolling = await fetchRoom(roomCode, token, controller.signal, quiet);
      if (keepPolling && !controller.signal.aborted) timer = window.setTimeout(() => void poll(true), 1100);
    };
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [fetchRoom, ready, roomCode, token]);

  async function createRoom(practice = false) {
    if (busyRequest.current) return;
    if (!name.trim() && !practice) return setError("請先輸入暱稱");
    busyRequest.current = true;
    setBusy(true);
    setError("");
    try {
      const { response, data } = await requestRoom<{ token?: string; room?: RoomView; error?: string }>("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name:name.trim() || "我", practice, rules:rules.id === "custom" ? customPayload(rules) : {id:rules.id} }) });
      if (!response.ok || !data.token || !data.room) throw new Error(data.error ?? "建立房間失敗");
      localStorage.setItem(`yique-riichi:${data.room.code}`, data.token);
      window.history.replaceState({}, "", `${window.location.pathname}?room=${data.room.code}`);
      cursor.current = { code: data.room.code, token: data.token, revision: 0 };
      setToken(data.token);
      setRoomCode(data.room.code);
      setRoom(data.room);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "建立房間失敗");
    } finally {
      busyRequest.current = false;
      setBusy(false);
    }
  }

  async function joinRoom() {
    if (busyRequest.current) return;
    if (!name.trim()) return setError("請先輸入暱稱");
    busyRequest.current = true;
    setBusy(true);
    setError("");
    try {
      const seatToken = (cursor.current.code === roomCode ? cursor.current.token : "") || token || createSeatToken();
      // Persist before POST: if its response is lost, polling/retry reclaims this seat.
      localStorage.setItem(`yique-riichi:${roomCode}`, seatToken);
      if (cursor.current.code !== roomCode || cursor.current.token !== seatToken) cursor.current = { code: roomCode, token: seatToken, revision: -1 };
      setToken(seatToken);
      const { response, data } = await requestRoom<{ token?: string; room?: RoomView; error?: string; revision?: number }>(`/api/rooms/${roomCode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "join", name, token: seatToken }) });
      if (!response.ok || data.token !== seatToken || !data.room) throw new Error(data.error ?? "加入房間失敗");
      if (acceptRoomSnapshot(cursor.current, roomCode, seatToken, data.revision ?? 0)) setRoom(data.room);
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "加入房間失敗");
    } finally {
      busyRequest.current = false;
      setBusy(false);
    }
  }

  async function sendAction(action: Record<string, unknown>) {
    if (!roomCode || !token || busyRequest.current) return;
    busyRequest.current = true;
    setBusy(true);
    setError("");
    try {
      const { response, data } = await requestRoom<{ room?: RoomView; error?: string; revision?: number }>(`/api/rooms/${roomCode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "action", token, action:{...action,prompt:room?.prompt} }) });
      if (!response.ok || !data.room) throw new Error(data.error ?? "操作失敗");
      if (acceptRoomSnapshot(cursor.current, roomCode, token, data.revision ?? 0)) setRoom(data.room);
      return true;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "操作失敗");
    } finally {
      busyRequest.current = false;
      setBusy(false);
    }
  }

  async function shareRoom() {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      if (navigator.share) await navigator.share({ title: "谐不压怔！一日麻！", text: `杨振山快来，就等你来玩了！房號 ${roomCode}`, url });
      else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else {
        // Local network HTTP pages do not have the secure Clipboard API.
        const field = document.createElement("textarea");
        field.value = url;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const success = document.execCommand("copy");
        field.remove();
        if (!success) throw new Error("copy failed");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      if (!(err instanceof DOMException && err.name==="AbortError")) setError("分享失敗，請從網址列複製連結");
    }
  }

  const entry = {name,onName:setName,busy,error};
  if (!ready && invited) return <main className="loading-screen"><span className="brand-seal">雀</span><p>正在進入朋友的牌桌…</p></main>;
  if (!roomCode) return <Hall {...entry} ready={ready} options={rules} change={setRules} create={createRoom}/>;
  if (!room) return <main className="loading-screen">
    <span className="brand-seal">雀</span>
    <p role={error ? "alert" : "status"}>{error || connectionIssue || "正在進入房間 "+roomCode+"…"}</p>
    {(error || connectionIssue) && <div className="entry-actions">
      <button className="primary-button" onClick={()=>window.location.reload()}>重新連線</button>
      <a className="quiet-button" href="/">返回大廳</a>
    </div>}
  </main>;
  const shared = {room,copy:shareRoom,copied,send:sendAction,connection:connectionIssue};
  if (room.viewerSeat===null || room.status==="lobby") return <Lobby {...entry} {...shared} join={joinRoom}/>;
  if (!room.game) return <main className="loading-screen">同步牌局中…</main>;
  return <Board {...shared} error={error} busy={busy} key={room.code+":"+room.game.round+":"+room.game.honba}/>;
}
