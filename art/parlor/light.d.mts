type Call="chi"|"pon"|"kan"|"riichi"|"win";
export const cues:Record<Call,{size:number;durationMs:number;frameMs:number;impactMs:number}>;
export function canvasPen(ctx:CanvasRenderingContext2D):object;
export function drawFrame(path:ReturnType<typeof canvasPen>,id:Call,frame:number):void;
