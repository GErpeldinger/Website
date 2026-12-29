// A browser marks the `finished` promise of a cancelled animation as handled, as Web Animations
// says; happy-dom leaves it as an unhandled rejection, which fails the run.
const animate: Element['animate'] = Reflect.get(Element.prototype, 'animate');

Element.prototype.animate = function (keyframes, options): Animation {
    const animation = animate.call(this, keyframes, options);
    animation.finished.catch(() => undefined);
    return animation;
};

// It has no `screen.orientation`, which every browser of the target has.
Object.defineProperty(screen, 'orientation', { value: new EventTarget() });
