import {memo, useEffect, useRef, useState} from 'react';
import {type LayoutChangeEvent} from 'react-native';
import {GestureDetector, GestureHandlerRootView, usePanGesture} from 'react-native-gesture-handler';
import Animated, {useAnimatedProps, useSharedValue} from 'react-native-reanimated';
import Svg, {Path} from 'react-native-svg';
import {scheduleOnRN} from 'react-native-worklets';

/** One finger stroke: points in the pad's own coordinates. */
export type Stroke = { x: number, y: number }[];

const INK = '#111827';
const STROKE_WIDTH = 3;

/** Points closer than this (px) to the previous one add nothing visible and are skipped. */
const MIN_STEP = 2;

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Props = {
    strokes: Stroke[];
    /** Called once per stroke, when the finger is lifted (not on every move: keeps drawing smooth). */
    onChange: (strokes: Stroke[]) => void;
    /** Called with true while the finger is down, e.g. to stop the page from scrolling. */
    onDrawing?: (drawing: boolean) => void;
    height?: number;
    /** The pad's width once laid out: needed for signatureSvgDataUrl(). */
    onWidth?: (width: number) => void;
};

function pathOf(stroke: Stroke): string {
    return stroke.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
}

/** The finished strokes: drawn again only when one is added or "Ulangi" clears them. */
const FinishedStrokes = memo(function FinishedStrokes({strokes}: { strokes: Stroke[] }) {
    return strokes.map((stroke, i) => (
        <Path key={i} d={pathOf(stroke)} stroke={INK} strokeWidth={STROKE_WIDTH}
              strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    ));
});

/**
 * Signature pad drawn with react-native-svg (no extra package). Turn the strokes into an
 * image with signatureSvgDataUrl(); the server makes the PNG from that SVG.
 *
 * The stroke being drawn never waits for JS: the pan gesture and the path of that stroke run on
 * the UI thread (gesture-handler + Reanimated). JS gets the stroke once, when the finger lifts.
 */
export function SignaturePad({strokes, onChange, onDrawing, height = 200, onWidth}: Props) {
    const [width, setWidth] = useState(0);
    // Read when a stroke ends (in a handler, not while rendering).
    const latest = useRef({strokes, onChange, onDrawing});
    useEffect(() => {
        latest.current = {strokes, onChange, onDrawing};
    }, [strokes, onChange, onDrawing]);

    // The stroke being drawn, on the UI thread: points as [x0, y0, x1, y1, ...] and its SVG path.
    const points = useSharedValue<number[]>([]);
    const path = useSharedValue('');
    const animatedProps = useAnimatedProps(() => ({d: path.get() || 'M 0 0'}));

    function drawing(on: boolean) {
        latest.current.onDrawing?.(on);
    }

    function finish(flat: number[]) {
        const {strokes: done, onChange: change, onDrawing: setDrawing} = latest.current;
        setDrawing?.(false);
        if (flat.length >= 2) {
            const stroke: Stroke = [];
            for (let i = 0; i < flat.length; i += 2) stroke.push({x: flat[i], y: flat[i + 1]});
            change([...done, stroke]);
        }
        path.set('');
    }

    const pan = usePanGesture({
        minDistance: 0,
        onBegin: (e) => {
            'worklet';
            points.set([e.x, e.y]);
            path.set(`M ${e.x.toFixed(1)} ${e.y.toFixed(1)}`);
            scheduleOnRN(drawing, true);
        },
        onUpdate: (e) => {
            'worklet';
            const flat = points.get();
            const lastX = flat[flat.length - 2];
            const lastY = flat[flat.length - 1];
            if (Math.hypot(e.x - lastX, e.y - lastY) < MIN_STEP) return;
            points.modify((value) => {
                'worklet';
                value.push(e.x, e.y);
                return value;
            });
            path.set(`${path.get()} L ${e.x.toFixed(1)} ${e.y.toFixed(1)}`);
        },
        onFinalize: () => {
            'worklet';
            scheduleOnRN(finish, points.get().slice());
            points.set([]);
        },
    });

    return (
        <GestureHandlerRootView>
            <GestureDetector gesture={pan}>
                <Animated.View onLayout={(e: LayoutChangeEvent) => {
                    setWidth(e.nativeEvent.layout.width);
                    onWidth?.(e.nativeEvent.layout.width);
                }}
                               className="overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white"
                               style={{height}}>
                    {width > 0 && (
                        <Svg width={width} height={height} pointerEvents="none">
                            <FinishedStrokes strokes={strokes}/>
                            <AnimatedPath animatedProps={animatedProps} stroke={INK} strokeWidth={STROKE_WIDTH}
                                          strokeLinecap="round" strokeLinejoin="round" fill="none"/>
                        </Svg>
                    )}
                </Animated.View>
            </GestureDetector>
        </GestureHandlerRootView>
    );
}

/** True when the pad has at least one line (a single tap is not a signature). */
export function hasInk(strokes: Stroke[]): boolean {
    return strokes.some((s) => s.length > 1);
}

/** "data:image/svg+xml;base64,...": only a viewBox and M/L paths, the shape the server reads. */
export function signatureSvgDataUrl(strokes: Stroke[], width: number, height: number): string {
    const paths = strokes
        .filter((s) => s.length > 1)
        .map((s) => `<path d="${pathOf(s)}" fill="none" stroke="${INK}" stroke-width="${STROKE_WIDTH}"/>`)
        .join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(width)} ${Math.round(height)}" `
        + `width="${Math.round(width)}" height="${Math.round(height)}">${paths}</svg>`;
    return `data:image/svg+xml;base64,${btoa(svg)}`;
}
