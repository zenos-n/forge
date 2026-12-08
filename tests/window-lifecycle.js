// Run the actual queue/move methods with a deterministic GLib timer fixture.
import Gio from 'gi://Gio';
const source = new TextDecoder().decode(Gio.File.new_for_path('lib/extension/window.js').load_contents(null)[1])
  .replace(/^import[\s\S]*?;\s*$/gm, '').replace(/^export /gm, '');
let timer;
let cancelled = false;
class Queue { constructor() {this.items = [];} enqueue(e) {this.items.push(e);} dequeue() {return this.items.shift();} get length() {return this.items.length;} }
const WindowManager = Function('GObject','Utils','Meta','GLib','Queue','Logger',source+'\nreturn WindowManager;')(
  {Object: class {},registerClass() {}}, {createEnum: names => Object.fromEntries(names.map((n,i)=>[n,i])),_disableDecorations() {}},
  {MaximizeFlags:{BOTH:3}}, {PRIORITY_DEFAULT:0,timeout_add(_p,_i,cb) {timer=cb;return 1;},Source:{remove() {cancelled=true;timer=null;}}}, Queue, {debug() {}});
const check=(v,m)=>{if(!v)throw Error(m);};
const manager=Object.create(WindowManager.prototype);
manager.eventQueue=new Queue();
const live={get_workspace:()=>({}),get_compositor_private:()=>({remove_all_transitions(){}}),set_unmaximize_flags(){},unmaximize(){this.calls++;},move_frame(){},move_resize_frame(){},calls:0};
for(const [name,window,expected] of [
  ['live',live,1],
  ['unmanaging before workspace removal',{...live,_forgeUnmanaging:true},0],
  ['workspace removed',{...live,get_workspace:()=>null},0],
  ['actor destroyed',{...live,get_compositor_private:()=>null},0],
]) {
  let calls=0;
  manager.queueEvent({window,callback:()=>calls++});
  timer();
  check(calls===expected,name+': stale queued action executed');
  window.calls=0;
  manager.move(window,{x:0,y:0,width:400,height:300});
  check(window.calls===expected,name+': stale native movement executed');
  print(name+': PASS');
}
let drained=false;
const closing={...live};
manager.queueEvent({window:closing,callback(){throw Error('Closed window executed');}});
manager.queueEvent({callback(){drained=true;}});
closing._forgeUnmanaging=true;
check(timer(),'Skipped event should keep later work scheduled');
timer();check(drained,'Generic queue work lost');
manager._removeSignals=()=>{};
manager.queueEvent({callback(){throw Error('Survived disable');}});
manager.disable();
check(cancelled&&manager.eventQueue.length===0,'Disable retained old window closures');
manager.queueEvent({callback(){}});check(manager.eventQueue.length===0,'Disabled manager accepted work');
print('close after enqueue, queue progress and disable cleanup: PASS');
