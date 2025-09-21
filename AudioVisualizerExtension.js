if (!Scratch.extensions.unsandboxed) {
    throw new Error('This extension must run unsandboxed');
}

(function(Scratch) {
    'use strict';

    class WaveLineVisualizer {
        constructor() {
            // User settings
            this.colorStops = ['#ff0000', '#00ff00', '#0000ff'];
            this.thickness = 2;
            this.sensitivity = 1;
            this.currentSound = null;

            // Audio / visualizer
            this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this._analyser = this._audioCtx.createAnalyser();
            this._analyser.fftSize = 1024;
            this._dataArray = new Uint8Array(this._analyser.frequencyBinCount);

            this._sourceNode = null;
            this._animationFrame = null;
        }

        getInfo() {
            return {
                id: 'wavelinevis',
                name: 'Wave Line Visualizer',
                color1: '#0D8ECF',
                color2: '#0A6A9D',
                blocks: [
                    {
                        opcode: 'setGradient',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set gradient [C1] [C2] [C3]',
                        arguments: {
                            C1: { type: Scratch.ArgumentType.STRING, defaultValue: '#ff0000' },
                            C2: { type: Scratch.ArgumentType.STRING, defaultValue: '#00ff00' },
                            C3: { type: Scratch.ArgumentType.STRING, defaultValue: '#0000ff' }
                        }
                    },
                    {
                        opcode: 'setThickness',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set line thickness [T]',
                        arguments: {
                            T: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2 }
                        }
                    },
                    {
                        opcode: 'setSensitivity',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set sensitivity [S]',
                        arguments: {
                            S: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 }
                        }
                    },
                    {
                        opcode: 'setSound',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set sound to [NAME]',
                        arguments: {
                            NAME: { type: Scratch.ArgumentType.STRING, defaultValue: 'pop' }
                        }
                    },
                    {
                        opcode: 'startVis',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'start visualizer at [OFFSET] seconds',
                        arguments: {
                            OFFSET: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 }
                        }
                    },
                    {
                        opcode: 'stopVis',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'stop visualizer'
                    }
                ]
            };
        }

        setGradient(args) {
            this.colorStops = [args.C1, args.C2, args.C3];
        }

        setThickness(args) {
            this.thickness = Number(args.T) || 2;
        }

        setSensitivity(args) {
            this.sensitivity = Number(args.S) || 1;
        }

        setSound(args) {
            this.currentSound = args.NAME;
        }

        async startVis(args) {
            if (!this.currentSound) return;

            const offset = Number(args.OFFSET) || 0;

            // Stop previous playback
            if (this._sourceNode) {
                try { this._sourceNode.stop(); } catch(e) {}
                this._sourceNode.disconnect();
                cancelAnimationFrame(this._animationFrame);
            }

            // Look up sound in project
            const runtime = Scratch.vm.runtime;
            let target = runtime.targets.find(t => t.sprite && t.sprite.sounds.length > 0);
            if (!target) return;
            let soundAsset = target.sprite.sounds.find(s => s.name === this.currentSound);
            if (!soundAsset) {
                console.warn('Sound not found:', this.currentSound);
                return;
            }

            // Decode audio buffer
            const buffer = await this._audioCtx.decodeAudioData(soundAsset.asset.data.buffer.slice(0));

            // Play sound
            const source = this._audioCtx.createBufferSource();
            source.buffer = buffer;
            source.connect(this._analyser);
            this._analyser.connect(this._audioCtx.destination);
            source.start(0, offset);
            this._sourceNode = source;

            // Draw visualizer
            const canvas = Scratch.renderer.canvas;
            const ctx = canvas.getContext('2d');

            const draw = () => {
                this._animationFrame = requestAnimationFrame(draw);

                this._analyser.getByteTimeDomainData(this._dataArray);

                const width = canvas.width;
                const height = canvas.height;

                ctx.clearRect(0, 0, width, height);

                // Gradient
                const gradient = ctx.createLinearGradient(0, 0, 0, height);
                gradient.addColorStop(0, this.colorStops[0]);
                gradient.addColorStop(0.5, this.colorStops[1]);
                gradient.addColorStop(1, this.colorStops[2]);
                ctx.strokeStyle = gradient;
                ctx.lineWidth = this.thickness;

                ctx.beginPath();
                const sliceWidth = width / this._dataArray.length;
                let x = 0;
                for (let i = 0; i < this._dataArray.length; i++) {
                    const v = this._dataArray[i] / 128.0;
                    const y = (v * height/2) * this.sensitivity;
                    if (i === 0) {
                        ctx.moveTo(x, y);
                    } else {
                        ctx.lineTo(x, y);
                    }
                    x += sliceWidth;
                }
                ctx.stroke();
            };
            draw();
        }

        stopVis() {
            if (this._sourceNode) {
                try { this._sourceNode.stop(); } catch(e) {}
                this._sourceNode.disconnect();
                this._sourceNode = null;
            }
            cancelAnimationFrame(this._animationFrame);
        }
    }

    Scratch.extensions.register(new WaveLineVisualizer());
})(Scratch);