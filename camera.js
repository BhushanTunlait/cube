/**
 * Camera Scanner for Rubik's Cube
 * This file handles the camera input and color detection for scanning a physical Rubik's cube
 */

class CubeScanner {
    constructor(cube) {
        this.cube = cube;
        this.videoElement = null;
        this.canvasElement = null;
        this.canvasContext = null;
        this.stream = null;
        this.isScanning = false;
        this.currentFace = 'up'; // Start with the up face
        this.facesScanned = {
            up: false,
            right: false,
            front: false,
            down: false,
            left: false,
            back: false
        };
        
        // Tuned color reference values in HSV for standard Rubik's cube colors
        // Note: red/orange/yellow are close in hue; we'll use tighter, customized scoring
        this.colorReferences = {
            white:  { h:   0, s:  0, v: 97 },
            yellow: { h:  58, s: 95, v: 95 },
            red:    { h:   0, s: 95, v: 90 },
            orange: { h:  28, s: 95, v: 92 },
            blue:   { h: 230, s: 95, v: 85 },
            green:  { h: 125, s: 90, v: 82 }
        };
        
        // Tolerance values for color matching - tuned for better red/orange/yellow separation
        this.colorTolerance = {
            h: 18,
            s: 28,
            v: 28
        };
        
        // Color confidence threshold
        this.confidenceThreshold = 0.65; // Slightly higher to avoid false positives
        
        // Center color calibration (for white balance)
        this.calibrated = false;
        this.whiteBalanceOffset = { h: 0, s: 0, v: 0 };
        
        // Maximum attempts for scanning a face before showing guidance
        this.maxScanAttempts = 3;
        this.scanAttempts = 0;

        // Default sRGB references for standard cube colors (approximate)
        this.defaultRGBReferences = {
            white:  { r: 255, g: 255, b: 255 },
            yellow: { r: 255, g: 255, b:   0 },
            red:    { r: 200, g:   0, b:   0 },
            orange: { r: 255, g: 128, b:   0 },
            blue:   { r:   0, g:   0, b: 255 },
            green:  { r:   0, g: 160, b:   0 }
        };

        // Convert default references to Lab
        this.labReferences = {};
        Object.entries(this.defaultRGBReferences).forEach(([name, rgb]) => {
            this.labReferences[name] = this.rgbToLab(rgb.r, rgb.g, rgb.b);
        });

        // Calibrated Lab references per session (populated from center stickers)
        this.calibratedLabReferences = {};

        // Temporal smoothing buffers for each of the 9 cells (Lab values)
        this.smoothingWindow = 5;
        this.labBuffers = Array.from({ length: 9 }, () => []);

        // Quick calibration state
        this.calibrationMode = false;
    }
    
    /**
     * Initialize the camera scanner
     * @param {string} videoContainerId - ID of the container to place the video element
     * @returns {Promise<boolean>} Whether initialization was successful
     */
    async initialize(videoContainerId) {
        const container = document.getElementById(videoContainerId);
        if (!container) {
            console.error(`Container with ID ${videoContainerId} not found`);
            return false;
        }
        
        // Create video element
        this.videoElement = document.createElement('video');
        this.videoElement.setAttribute('autoplay', '');
        this.videoElement.setAttribute('playsinline', '');
        this.videoElement.style.width = '100%';
        this.videoElement.style.height = 'auto';
        this.videoElement.style.transform = 'scaleX(-1)'; // Mirror the video
        container.appendChild(this.videoElement);
        
        // Create canvas element (for processing frames)
        this.canvasElement = document.createElement('canvas');
        this.canvasElement.style.display = 'none';
        container.appendChild(this.canvasElement);
        this.canvasContext = this.canvasElement.getContext('2d');
        
        // Create overlay for scanning guides
        this.createScanningOverlay(container);
        
        try {
            // Request camera access
            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'environment', // Use back camera if available
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });
            
            this.videoElement.srcObject = this.stream;
            
            // Wait for video to be ready
            return new Promise(resolve => {
                this.videoElement.onloadedmetadata = () => {
                    // Set canvas size to match video
                    this.canvasElement.width = this.videoElement.videoWidth;
                    this.canvasElement.height = this.videoElement.videoHeight;
                    resolve(true);
                };
            });
        } catch (error) {
            console.error('Error accessing camera:', error);
            this.showCameraError(container);
            return false;
        }
    }
    
    /**
     * Create an overlay for scanning guides
     * @param {HTMLElement} container - The container element
     */
    createScanningOverlay(container) {
        const overlay = document.createElement('div');
        overlay.className = 'scanning-overlay';
        overlay.style.position = 'absolute';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.pointerEvents = 'none';
        overlay.style.display = 'flex';
        overlay.style.flexDirection = 'column';
        overlay.style.justifyContent = 'center';
        overlay.style.alignItems = 'center';
        
        // Create grid for cube face
        const grid = document.createElement('div');
        grid.className = 'scanning-grid';
        grid.style.display = 'grid';
        grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
        grid.style.gridTemplateRows = 'repeat(3, 1fr)';
        grid.style.gap = '2px';
        grid.style.width = '200px';
        grid.style.height = '200px';
        grid.style.border = '2px solid white';
        
        // Create 9 cells for the grid
        for (let i = 0; i < 9; i++) {
            const cell = document.createElement('div');
            cell.className = 'scanning-cell';
            cell.setAttribute('data-index', i);
            cell.style.border = '1px solid rgba(255, 255, 255, 0.5)';
            cell.style.backgroundColor = 'rgba(0, 0, 0, 0.2)';
            grid.appendChild(cell);
        }
        
        // Create face indicator
        const faceIndicator = document.createElement('div');
        faceIndicator.className = 'face-indicator';
        faceIndicator.style.marginTop = '20px';
        faceIndicator.style.padding = '10px';
        faceIndicator.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        faceIndicator.style.color = 'white';
        faceIndicator.style.borderRadius = '5px';
        faceIndicator.textContent = 'Scanning: UP face';
        
        overlay.appendChild(grid);
        overlay.appendChild(faceIndicator);
        container.appendChild(overlay);
        
        // Store references
        this.overlay = overlay;
        this.grid = grid;
        this.faceIndicator = faceIndicator;
    }
    
    /**
     * Show camera error message
     * @param {HTMLElement} container - The container element
     */
    showCameraError(container) {
        const errorMessage = document.createElement('div');
        errorMessage.style.color = 'red';
        errorMessage.style.padding = '20px';
        errorMessage.style.textAlign = 'center';
        errorMessage.innerHTML = `
            <p><strong>Camera access denied or not available</strong></p>
            <p>Please make sure you've granted camera permissions and are using a device with a camera.</p>
            <p>You can still input the cube colors manually.</p>
        `;
        container.innerHTML = '';
        container.appendChild(errorMessage);
    }
    
    /**
     * Start the scanning process
     */
    startScanning() {
        if (!this.videoElement || !this.stream) {
            console.error('Camera not initialized');
            return false;
        }
        
        this.isScanning = true;
        this.resetScanProgress();
        this.updateFaceIndicator();
        
        // Add auto-calibration for better color detection
        this.calibrateWhiteBalance();
        
        this.scanFrame();
        return true;
    }
    
    /**
     * Calibrate white balance by sampling the center of the video
     * This helps adjust for different lighting conditions
     */
    calibrateWhiteBalance() {
        // Wait a bit for camera to adjust exposure
        setTimeout(() => {
            if (!this.isScanning) return;
            
            // Draw current frame to canvas
            this.canvasContext.drawImage(
                this.videoElement,
                0, 0,
                this.canvasElement.width,
                this.canvasElement.height
            );
            
            // Sample center of frame (assuming it's a neutral color)
            const centerX = this.canvasElement.width / 2;
            const centerY = this.canvasElement.height / 2;
            const centerColor = this.sampleColor(centerX, centerY);
            
            // Calculate offset from ideal white/gray
            // We don't adjust hue for white balance, just saturation and value
            this.whiteBalanceOffset = {
                h: 0,
                s: Math.max(-centerColor.s, -30), // Reduce saturation if needed
                v: Math.min(100 - centerColor.v, 30) // Increase value if needed
            };
            
            // Adjust color references based on lighting conditions
            this.adjustColorReferences(centerColor);
            
            this.calibrated = true;
            console.log('White balance calibrated:', this.whiteBalanceOffset);
        }, 1000);
    }
    
    /**
     * Adjust color references based on ambient lighting
     * @param {Object} ambientColor - HSV values of ambient lighting
     */
    adjustColorReferences(ambientColor) {
        // If lighting is very warm (yellowish), adjust blue and green references
        if (ambientColor.h >= 30 && ambientColor.h <= 60 && ambientColor.s > 20) {
            // Warm lighting tends to make blues appear darker
            this.colorReferences.blue.v = Math.max(75, this.colorReferences.blue.v - 5);
            // And can shift green towards yellow
            this.colorReferences.green.h = Math.max(110, this.colorReferences.green.h - 5);
        }
        
        // If lighting is very cool (bluish), adjust red and orange references
        if ((ambientColor.h >= 180 && ambientColor.h <= 240) && ambientColor.s > 20) {
            // Cool lighting can make reds appear darker
            this.colorReferences.red.v = Math.max(80, this.colorReferences.red.v - 5);
            this.colorReferences.orange.v = Math.max(80, this.colorReferences.orange.v - 5);
        }
        
        // If lighting is very dim (low value), increase value thresholds
        if (ambientColor.v < 50) {
            // In dim lighting, all colors appear darker
            Object.keys(this.colorReferences).forEach(color => {
                if (color !== 'white') { // Don't adjust white
                    this.colorReferences[color].v = Math.max(70, this.colorReferences[color].v - 10);
                }
            });
        }
        
        console.log('Color references adjusted for lighting conditions');
    }
    
    /**
     * Stop the scanning process
     */
    stopScanning() {
        this.isScanning = false;
        
        // Stop the camera stream
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }
        
        // Remove video element
        if (this.videoElement && this.videoElement.parentNode) {
            this.videoElement.parentNode.removeChild(this.videoElement);
            this.videoElement = null;
        }
        
        // Remove canvas element
        if (this.canvasElement && this.canvasElement.parentNode) {
            this.canvasElement.parentNode.removeChild(this.canvasElement);
            this.canvasElement = null;
            this.canvasContext = null;
        }
        
        // Remove overlay
        if (this.overlay && this.overlay.parentNode) {
            this.overlay.parentNode.removeChild(this.overlay);
            this.overlay = null;
        }
    }
    
    /**
     * Reset scan progress
     */
    resetScanProgress() {
        this.currentFace = 'up';
        this.facesScanned = {
            up: false,
            right: false,
            front: false,
            down: false,
            left: false,
            back: false
        };
        this.scanAttempts = 0;
        this.calibrated = false; // Reset calibration to force a new one
        
        // Reset temporal smoothing buffers
        this.labBuffers = Array.from({ length: 9 }, () => []);

        // Reset any confidence indicators
        const confidenceIndicator = document.querySelector('.confidence-indicator');
        if (confidenceIndicator) {
            confidenceIndicator.remove();
        }
        
        // Reset any orientation guides
        const orientationGuide = document.querySelector('.orientation-guide');
        if (orientationGuide) {
            orientationGuide.remove();
        }
        
        // Clear cell contents
        const cells = this.grid?.querySelectorAll('.scanning-cell');
        if (cells) {
            Array.from(cells).forEach(cell => {
                cell.textContent = '';
                cell.style.border = '1px solid rgba(255, 255, 255, 0.5)';
                cell.style.backgroundColor = 'rgba(0, 0, 0, 0.2)';
            });
        }
        
        // Re-calibrate white balance
        setTimeout(() => {
            this.calibrateWhiteBalance();
        }, 500);
    }
    
    /**
     * Update the face indicator
     */
    updateFaceIndicator() {
        if (!this.faceIndicator) return;
        
        const faceNames = {
            up: 'TOP (White center)',
            right: 'RIGHT (Blue center)',
            front: 'FRONT (Red center)',
            down: 'BOTTOM (Yellow center)',
            left: 'LEFT (Green center)',
            back: 'BACK (Orange center)'
        };
        
        this.faceIndicator.textContent = `Scanning: ${faceNames[this.currentFace]} face`;
        
        // Add orientation instructions
        this.showOrientationGuide();
    }
    
    /**
     * Show a visual guide for cube orientation
     */
    showOrientationGuide() {
        // Remove any existing guide
        const existingGuide = document.querySelector('.orientation-guide');
        if (existingGuide) {
            existingGuide.remove();
        }
        
        // Create a new guide
        const guide = document.createElement('div');
        guide.className = 'orientation-guide';
        guide.style.position = 'absolute';
        guide.style.bottom = '10px';
        guide.style.left = '50%';
        guide.style.transform = 'translateX(-50%)';
        guide.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
        guide.style.color = 'white';
        guide.style.padding = '10px';
        guide.style.borderRadius = '5px';
        guide.style.maxWidth = '80%';
        guide.style.textAlign = 'center';
        guide.style.zIndex = '1000';
        
        // Set instructions based on current face
        let instructions = '';
        switch (this.currentFace) {
            case 'up':
                instructions = 'Hold the cube with WHITE center on TOP';
                break;
            case 'down':
                instructions = 'Flip the cube to show YELLOW center on BOTTOM';
                break;
            case 'front':
                instructions = 'Hold the cube with RED center facing the CAMERA';
                break;
            case 'back':
                instructions = 'Rotate the cube to show ORANGE center facing the CAMERA';
                break;
            case 'left':
                instructions = 'Rotate the cube to show GREEN center facing the CAMERA';
                break;
            case 'right':
                instructions = 'Rotate the cube to show BLUE center facing the CAMERA';
                break;
        }
        
        guide.textContent = instructions;
        
        // Add to the document
        document.body.appendChild(guide);
        
        // Remove after 5 seconds
        setTimeout(() => {
            if (guide.parentNode) {
                guide.parentNode.removeChild(guide);
            }
        }, 5000);
    }
    
    /**
     * Process a single video frame
     */
    scanFrame() {
        if (!this.isScanning) return;
        
        // Draw the current video frame to the canvas
        this.canvasContext.drawImage(
            this.videoElement,
            0, 0,
            this.canvasElement.width,
            this.canvasElement.height
        );
        
        // Get the grid cells
        const cells = this.grid.querySelectorAll('.scanning-cell');
        
        // Calculate the center points for each cell in the grid
        const gridRect = this.grid.getBoundingClientRect();
        const videoRect = this.videoElement.getBoundingClientRect();
        
        const cellWidth = gridRect.width / 3;
        const cellHeight = gridRect.height / 3;
        
        // Detect colors for each cell
        const detectedColors = [];
        let totalConfidence = 0;
        
        const expectedFaceColor = this.getExpectedColorForCurrentFace();

        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                const cellIndex = row * 3 + col;
                
                // Calculate the position in the video/canvas
                const x = (gridRect.left - videoRect.left + (col + 0.5) * cellWidth) / videoRect.width * this.canvasElement.width;
                const y = (gridRect.top - videoRect.top + (row + 0.5) * cellHeight) / videoRect.height * this.canvasElement.height;
                
                // Sample the color at this position (returns RGB+HSV)
                const color = this.sampleColor(x, y);

                // Convert RGB to Lab and add to temporal buffer
                const labColor = this.rgbToLab(color.r, color.g, color.b);
                this.addLabSample(cellIndex, labColor);

                // Use averaged Lab for classification to stabilize results
                const avgLab = this.getAveragedLab(cellIndex) || labColor;

                // Determine the closest cube color using DeltaE with averaged Lab
                let result = this.determineColorLab(avgLab, expectedFaceColor);

                // Force center sticker to expected face color and use it for calibration
                if (cellIndex === 4 && expectedFaceColor) {
                    // Update calibrated Lab reference for this face color using the averaged center Lab
                    const centerLab = avgLab;
                    this.calibratedLabReferences[expectedFaceColor] = centerLab;
                    result = { color: expectedFaceColor, confidence: 1.0 };
                }
                const cubeColor = result.color;
                const confidence = result.confidence || 0.8;
                totalConfidence += confidence;
                detectedColors.push(cubeColor);
                
                // Update the cell background color
                cells[cellIndex].style.backgroundColor = cubeColor;
                
                // Visualize confidence with border color and width
                const borderWidth = Math.max(1, Math.min(5, Math.round(confidence * 5)));
                
                // Color border based on confidence level
                let borderColor;
                if (confidence > 0.8) {
                    borderColor = '#00c853'; // Green for high confidence
                } else if (confidence > 0.6) {
                    borderColor = '#ffab00'; // Amber for medium confidence
                } else {
                    borderColor = '#ff3d00'; // Red for low confidence
                }
                
                cells[cellIndex].style.border = `${borderWidth}px solid ${borderColor}`;
                
                // Add color name as text overlay for better feedback
                cells[cellIndex].textContent = cubeColor.charAt(0).toUpperCase();
                cells[cellIndex].style.color = (cubeColor === 'white' || cubeColor === 'yellow') ? 'black' : 'white';
                cells[cellIndex].style.textAlign = 'center';
                cells[cellIndex].style.fontWeight = 'bold';
            }
        }
        
        // Update overall confidence indicator
        const avgConfidence = totalConfidence / 9;
        this.updateConfidenceIndicator(avgConfidence);
        
        // Request the next frame
        requestAnimationFrame(() => this.scanFrame());
    }

    /**
     * Add a Lab sample to the temporal buffer for a cell
     */
    addLabSample(cellIndex, labSample) {
        const buf = this.labBuffers[cellIndex];
        buf.push(labSample);
        if (buf.length > this.smoothingWindow) {
            buf.shift();
        }
    }

    /**
     * Get averaged Lab value from the buffer for a cell
     */
    getAveragedLab(cellIndex) {
        const buf = this.labBuffers[cellIndex];
        if (!buf || buf.length === 0) return null;
        const sum = buf.reduce((acc, v) => ({ L: acc.L + v.L, a: acc.a + v.a, b: acc.b + v.b }), { L: 0, a: 0, b: 0 });
        const n = buf.length;
        return { L: sum.L / n, a: sum.a / n, b: sum.b / n };
    }

    /**
     * Quick calibration helpers (optional): record center sticker Lab per face
     */
    beginQuickCalibration() {
        this.calibrationMode = true;
        this.calibratedLabReferences = {};
        // Also reset buffers so centers are fresh
        this.labBuffers = Array.from({ length: 9 }, () => []);
    }

    recordCenterForCurrentFace() {
        // Use cell index 4 (center) averaged Lab to calibrate
        const centerLab = this.getAveragedLab(4);
        const expected = this.getExpectedColorForCurrentFace();
        if (centerLab && expected) {
            this.calibratedLabReferences[expected] = centerLab;
            return true;
        }
        return false;
    }

    endQuickCalibration() {
        this.calibrationMode = false;
    }

    /**
     * Map expected center color for the current face to bias detection and lock center sticker
     */
    getExpectedColorForCurrentFace() {
        const map = {
            up: 'white',
            down: 'yellow',
            front: 'red',
            back: 'orange',
            left: 'green',
            right: 'blue'
        };
        return map[this.currentFace] || null;
    }
    
    /**
     * Update the confidence indicator
     * @param {number} confidence - The confidence level (0-1)
     */
    updateConfidenceIndicator(confidence) {
        // Create or get the confidence indicator
        let indicator = document.querySelector('.confidence-indicator');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.className = 'confidence-indicator';
            indicator.style.position = 'absolute';
            indicator.style.top = '10px';
            indicator.style.right = '10px';
            indicator.style.padding = '5px 10px';
            indicator.style.borderRadius = '5px';
            indicator.style.fontWeight = 'bold';
            indicator.style.zIndex = '1000';
            document.body.appendChild(indicator);
        }
        
        // Update the indicator based on confidence
        let color, text;
        if (confidence > 0.8) {
            color = '#00c853'; // Green
            text = 'High Confidence';
        } else if (confidence > this.confidenceThreshold) {
            color = '#ffab00'; // Amber
            text = 'Medium Confidence';
        } else {
            color = '#ff3d00'; // Red
            text = 'Low Confidence';
        }
        
        indicator.style.backgroundColor = color;
        indicator.style.color = (color === '#ffab00') ? 'black' : 'white';
        indicator.textContent = `${text} (${Math.round(confidence * 100)}%)`;
    }
    
    /**
     * Sample the color at a specific point in the canvas
     * @param {number} x - X coordinate
     * @param {number} y - Y coordinate
     * @returns {Object} HSV color values and confidence score
     */
    sampleColor(x, y) {
        // Median-based sampling within a square window to reduce noise
        const size = 13; // odd number size window
        const half = Math.floor(size / 2);
        const sx = Math.max(0, Math.round(x) - half);
        const sy = Math.max(0, Math.round(y) - half);
        const imageData = this.canvasContext.getImageData(sx, sy, size, size);
        const data = imageData.data;

        const rValues = [];
        const gValues = [];
        const bValues = [];

        for (let i = 0; i < data.length; i += 4) {
            rValues.push(data[i]);
            gValues.push(data[i + 1]);
            bValues.push(data[i + 2]);
        }

        // Helper to compute median
        const median = (arr) => {
            const a = arr.slice().sort((m, n) => m - n);
            const mid = Math.floor(a.length / 2);
            return a.length % 2 ? a[mid] : Math.round((a[mid - 1] + a[mid]) / 2);
        };

        const rMed = median(rValues);
        const gMed = median(gValues);
        const bMed = median(bValues);

        // Variance around median for confidence estimation
        const rVar = this.calculateVariance(rValues, rMed);
        const gVar = this.calculateVariance(gValues, gMed);
        const bVar = this.calculateVariance(bValues, bMed);
        const avgVar = (rVar + gVar + bVar) / 3;
        const confidence = Math.max(0, Math.min(1, 1 - (avgVar / 2500)));

        const hsvColor = this.rgbToHsv(rMed, gMed, bMed);
        // Return both RGB and HSV so callers can choose the matching space
        return { r: rMed, g: gMed, b: bMed, ...hsvColor, confidence };
    }
    
    /**
     * Calculate variance of a set of values
     * @param {Array} values - Array of values
     * @param {number} mean - Mean value
     * @returns {number} Variance
     */
    calculateVariance(values, mean) {
        return values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
    }
    
    /**
     * Convert RGB to HSV color space
     * @param {number} r - Red (0-255)
     * @param {number} g - Green (0-255)
     * @param {number} b - Blue (0-255)
     * @returns {Object} HSV values (h: 0-360, s: 0-100, v: 0-100)
     */
    rgbToHsv(r, g, b) {
        r /= 255;
        g /= 255;
        b /= 255;
        
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const diff = max - min;
        
        let h = 0;
        let s = max === 0 ? 0 : diff / max * 100;
        let v = max * 100;
        
        if (max === min) {
            h = 0; // achromatic (gray)
        } else {
            if (max === r) {
                h = ((g - b) / diff + (g < b ? 6 : 0)) * 60;
            } else if (max === g) {
                h = ((b - r) / diff + 2) * 60;
            } else if (max === b) {
                h = ((r - g) / diff + 4) * 60;
            }
        }
        
        return { h, s, v };
    }
    
    /**
     * Convert HSV to RGB color space
     * @param {number} h - Hue (0-360)
     * @param {number} s - Saturation (0-100)
     * @param {number} v - Value (0-100)
     * @returns {Object} RGB values (0-255)
     */
    hsvToRgb(h, s, v) {
        h = h / 360;
        s = s / 100;
        v = v / 100;
        
        let r, g, b;
        
        if (s === 0) {
            r = g = b = v; // achromatic (gray)
        } else {
            const i = Math.floor(h * 6);
            const f = h * 6 - i;
            const p = v * (1 - s);
            const q = v * (1 - f * s);
            const t = v * (1 - (1 - f) * s);
            
            switch (i % 6) {
                case 0: r = v; g = t; b = p; break;
                case 1: r = q; g = v; b = p; break;
                case 2: r = p; g = v; b = t; break;
                case 3: r = p; g = q; b = v; break;
                case 4: r = t; g = p; b = v; break;
                case 5: r = v; g = p; b = q; break;
            }
        }
        
        return {
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255)
        };
    }

    /**
     * Convert sRGB (0-255) to XYZ (D65)
     */
    rgbToXyz(r, g, b) {
        // sRGB to linear
        const srgbToLinear = (u) => {
            u /= 255;
            return u <= 0.04045 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
        };
        const R = srgbToLinear(r);
        const G = srgbToLinear(g);
        const B = srgbToLinear(b);

        // Linear RGB to XYZ (sRGB D65)
        const X = R * 0.4124564 + G * 0.3575761 + B * 0.1804375;
        const Y = R * 0.2126729 + G * 0.7151522 + B * 0.0721750;
        const Z = R * 0.0193339 + G * 0.1191920 + B * 0.9503041;
        return { X, Y, Z };
    }

    /**
     * Convert sRGB to CIE Lab (D65/2°)
     */
    rgbToLab(r, g, b) {
        const { X, Y, Z } = this.rgbToXyz(r, g, b);
        // Reference white D65
        const Xn = 0.95047;
        const Yn = 1.00000;
        const Zn = 1.08883;

        const fx = this._labF(X / Xn);
        const fy = this._labF(Y / Yn);
        const fz = this._labF(Z / Zn);
        const L = 116 * fy - 16;
        const a = 500 * (fx - fy);
        const b2 = 200 * (fy - fz);
        return { L, a, b: b2 };
    }

    _labF(t) {
        const delta = 6 / 29;
        return t > Math.pow(delta, 3)
            ? Math.cbrt(t)
            : (t / (3 * Math.pow(delta, 2))) + (4 / 29);
    }

    /**
     * CIEDE2000 color-difference formula
     * Returns DeltaE (lower is closer)
     */
    deltaE2000(lab1, lab2) {
        // Implementation adapted for readability
        const deg2rad = Math.PI / 180;
        const rad2deg = 180 / Math.PI;

        const L1 = lab1.L, a1 = lab1.a, b1 = lab1.b;
        const L2 = lab2.L, a2 = lab2.a, b2 = lab2.b;

        const avgLp = (L1 + L2) / 2;
        const C1 = Math.sqrt(a1 * a1 + b1 * b1);
        const C2 = Math.sqrt(a2 * a2 + b2 * b2);
        const avgC = (C1 + C2) / 2;

        const G = 0.5 * (1 - Math.sqrt(Math.pow(avgC, 7) / (Math.pow(avgC, 7) + Math.pow(25, 7))));
        const a1p = (1 + G) * a1;
        const a2p = (1 + G) * a2;
        const C1p = Math.sqrt(a1p * a1p + b1 * b1);
        const C2p = Math.sqrt(a2p * a2p + b2 * b2);
        const avgCp = (C1p + C2p) / 2;

        const h1p = Math.atan2(b1, a1p) * rad2deg + (Math.atan2(b1, a1p) >= 0 ? 0 : 360);
        const h2p = Math.atan2(b2, a2p) * rad2deg + (Math.atan2(b2, a2p) >= 0 ? 0 : 360);

        let deltahp;
        const diffh = h2p - h1p;
        if (C1p * C2p === 0) {
            deltahp = 0;
        } else if (Math.abs(diffh) <= 180) {
            deltahp = diffh;
        } else if (diffh > 180) {
            deltahp = diffh - 360;
        } else {
            deltahp = diffh + 360;
        }
        const deltaLp = L2 - L1;
        const deltaCp = C2p - C1p;
        const deltaHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((deltahp / 2) * deg2rad);

        const avgHp = (() => {
            if (C1p * C2p === 0) return h1p + h2p;
            const hsum = h1p + h2p;
            if (Math.abs(h1p - h2p) <= 180) return hsum / 2;
            return hsum < 360 ? (hsum + 360) / 2 : (hsum - 360) / 2;
        })();

        const T = 1 - 0.17 * Math.cos((avgHp - 30) * deg2rad)
                    + 0.24 * Math.cos((2 * avgHp) * deg2rad)
                    + 0.32 * Math.cos((3 * avgHp + 6) * deg2rad)
                    - 0.20 * Math.cos((4 * avgHp - 63) * deg2rad);

        const SL = 1 + (0.015 * Math.pow(avgLp - 50, 2)) / Math.sqrt(20 + Math.pow(avgLp - 50, 2));
        const SC = 1 + 0.045 * avgCp;
        const SH = 1 + 0.015 * avgCp * T;

        const deltaTheta = 30 * Math.exp(-Math.pow((avgHp - 275) / 25, 2));
        const RC = 2 * Math.sqrt(Math.pow(avgCp, 7) / (Math.pow(avgCp, 7) + Math.pow(25, 7)));
        const RT = -RC * Math.sin(2 * deltaTheta * deg2rad);

        const KL = 1, KC = 1, KH = 1;
        const dE = Math.sqrt(
            Math.pow(deltaLp / (KL * SL), 2) +
            Math.pow(deltaCp / (KC * SC), 2) +
            Math.pow(deltaHp / (KH * SH), 2) +
            RT * (deltaCp / (KC * SC)) * (deltaHp / (KH * SH))
        );
        return dE;
    }

    /**
     * Determine color using CIEDE2000 against calibrated (or default) Lab references
     */
    determineColorLab(labColor, expectedColor = null) {
        let best = { name: 'white', dE: Infinity };
        let secondBest = { name: 'white', dE: Infinity };
        for (const name of Object.keys(this.labReferences)) {
            const refLab = this.calibratedLabReferences[name] || this.labReferences[name];
            const dE = this.deltaE2000(labColor, refLab);
            if (dE < best.dE) {
                secondBest = best;
                best = { name, dE };
            } else if (dE < secondBest.dE) {
                secondBest = { name, dE };
            }
        }

        // Small bias towards expected face color to break ties
        if (expectedColor && best.name !== expectedColor) {
            const expectedRef = this.calibratedLabReferences[expectedColor] || this.labReferences[expectedColor];
            const expectedDE = this.deltaE2000(labColor, expectedRef) - 0.5; // slight bias
            if (expectedDE < best.dE) {
                secondBest = best;
                best = { name: expectedColor, dE: expectedDE };
            }
        }

        // Confidence inversely proportional to DeltaE and difference to second-best
        const diff = Math.max(0.0001, secondBest.dE - best.dE);
        let confidence = Math.max(0, Math.min(1, 1 - best.dE / 40)); // 0..1 where <10 is strong
        const separationBoost = Math.max(0, Math.min(1, diff / 10));
        confidence = Math.max(confidence, separationBoost);

        return { color: best.name, confidence };
    }
    
    /**
     * Determine the closest cube color to the sampled color
     * @param {Object} color - HSV color values with confidence
     * @returns {Object} The determined cube color and confidence
     */
    determineColor(color, expectedColor = null) {
        // Apply white balance correction if calibrated
        let adjustedColor = { ...color };
        if (this.calibrated) {
            adjustedColor.h = (adjustedColor.h + this.whiteBalanceOffset.h) % 360;
            adjustedColor.s = Math.max(0, Math.min(100, adjustedColor.s + this.whiteBalanceOffset.s));
            adjustedColor.v = Math.max(0, Math.min(100, adjustedColor.v + this.whiteBalanceOffset.v));
        }
        
        // Get base confidence from color sampling
        const baseConfidence = color.confidence || 1.0;
        
        // Improved white detection (low saturation, high value)
        if (adjustedColor.s < 25 && adjustedColor.v > 65) {
            const whiteConfidence = baseConfidence * (1 - (adjustedColor.s / 25)) * (adjustedColor.v / 100);
            return { color: 'white', confidence: whiteConfidence };
        }
        
        // Improved yellow detection (high saturation, high value, hue around 60)
        if (adjustedColor.h >= 40 && adjustedColor.h <= 80 && adjustedColor.s > 60 && adjustedColor.v > 70) {
            const yellowConfidence = baseConfidence * (adjustedColor.s / 100) * (adjustedColor.v / 100);
            return { color: 'yellow', confidence: yellowConfidence };
        }
        
        // Special case for black/very dark colors (low value)
        if (adjustedColor.v < 25) {
            // For Rubik's cube, we don't have black, so map to closest color
            // This helps with shadows and poor lighting
            const result = this.findClosestColorByHue(adjustedColor);
            // Lower confidence for dark colors
            return { color: result, confidence: baseConfidence * 0.7 };
        }
        
        let minScore = Infinity;
        let closestColor = 'white';
        let scores = {};
        
        // Calculate scores for all colors
        for (const [name, reference] of Object.entries(this.colorReferences)) {
            let score = this.colorMatchScore(adjustedColor, reference);
            // Small bias toward expected face color to break ties only
            if (expectedColor && name === expectedColor) {
                score = Math.max(0, score - 0.15);
            }
            scores[name] = score;
            if (score < minScore) {
                minScore = score;
                closestColor = name;
            }
        }
        
        // Calculate second best score to determine confidence
        let secondBestScore = Infinity;
        for (const [name, score] of Object.entries(scores)) {
            if (name !== closestColor && score < secondBestScore) {
                secondBestScore = score;
            }
        }
        
        // Calculate confidence based on difference between best and second best
        // The bigger the gap, the more confident we are
        const scoreDifference = secondBestScore - minScore;
        const matchConfidence = Math.min(1, scoreDifference / 1.5);
        
        // Combine base confidence with match confidence
        const finalConfidence = baseConfidence * matchConfidence;
        
        // return { 
        //     color: closestColor, 
        //     confidence: finalConfidence,
        //     score: minScore
        // };

        return { 
            color: closestColor, 
            confidence: finalConfidence 
        };
    }

    
    /**
     * Find the closest color based only on hue (for dark colors)
     * @param {Object} color - HSV color
     * @returns {string} The closest color name
     */
    findClosestColorByHue(color) {
        // If saturation is very low, it's likely white/gray/black
        if (color.s < 15) return 'white';
        
        let minHueDiff = Infinity;
        let closestColor = 'white';
        
        for (const [name, reference] of Object.entries(this.colorReferences)) {
            if (name === 'white') continue; // Skip white for hue comparison
            
            // Calculate the shortest distance in the hue circle (0-360)
            let hueDiff = Math.abs(color.h - reference.h);
            if (hueDiff > 180) hueDiff = 360 - hueDiff;
            
            if (hueDiff < minHueDiff) {
                minHueDiff = hueDiff;
                closestColor = name;
            }
        }
        
        return closestColor;
    }
    
    /**
     * Calculate a match score between two colors in HSV space
     * @param {Object} color1 - First HSV color
     * @param {Object} color2 - Second HSV color
     * @returns {number} The match score (lower is better)
     */
    colorMatchScore(color1, color2) {
        // For white, prioritize saturation and value
        if (color2.s < 15) { // Reference is white or near-white
            return (color1.s * 2.5) + Math.abs(100 - color1.v) * 1.5;
        }
        
        // Special case for yellow (around 60° hue)
        if (color2.h >= 50 && color2.h <= 70) {
            let hueDiff = Math.abs(color1.h - color2.h);
            if (hueDiff > 180) hueDiff = 360 - hueDiff;
            
            // Yellow is sensitive to hue differences
            return (hueDiff * 4.0) + Math.abs(color1.s - color2.s) * 0.8 + Math.abs(color1.v - color2.v) * 0.5;
        }
        
        // For red/orange differentiation (around 0-30° hue)
        if ((color2.h <= 30 || color2.h >= 330)) {
            let hueDiff = Math.abs(color1.h - color2.h);
            if (hueDiff > 180) hueDiff = 360 - hueDiff;
            
            // Red/orange need more hue sensitivity
            return (hueDiff * 3.5) + Math.abs(color1.s - color2.s) * 0.7 + Math.abs(color1.v - color2.v) * 0.7;
        }
        
        // For other colors, calculate weighted distance in HSV space
        // Hue is circular (0-360), so we need special handling
        let hueDiff = Math.abs(color1.h - color2.h);
        if (hueDiff > 180) hueDiff = 360 - hueDiff;
        
        // Normalize and weight the components
        const normalizedHueDiff = hueDiff / 180.0;
        const normalizedSatDiff = Math.abs(color1.s - color2.s) / 100.0;
        const normalizedValDiff = Math.abs(color1.v - color2.v) / 100.0;
        
        // Weighted score (hue is most important for color identification)
        return (normalizedHueDiff * 3.5) + (normalizedSatDiff * 1.2) + (normalizedValDiff * 0.8);
    }
    
    /**
     * Capture the current face
     * @returns {boolean} Whether the capture was successful
     */
    captureFace() {
        if (!this.isScanning) return false;
        
        // Get the colors from the grid cells
        const cells = this.grid.querySelectorAll('.scanning-cell');
        const colors = [];
        const confidences = [];
        
        // Extract colors and calculate confidence for each cell
        Array.from(cells).forEach(cell => {
            const style = window.getComputedStyle(cell);
            const backgroundColor = style.backgroundColor;
            const result = this.determineColor(this.rgbToHsv(...this.parseRgb(backgroundColor)));
            colors.push(result.color);
            confidences.push(result.confidence || 0.8); // Default confidence if not available
        });
        
        // Calculate average confidence for this face
        const avgConfidence = confidences.reduce((sum, conf) => sum + conf, 0) / confidences.length;
        
        // Check for duplicate colors that shouldn't appear multiple times in center positions
        const centerColor = colors[4]; // Center piece color
        let colorCounts = {};
        colors.forEach(color => {
            colorCounts[color] = (colorCounts[color] || 0) + 1;
        });
        
        // Only accept the face if confidence is above threshold
        if (avgConfidence < this.confidenceThreshold) {
            this.scanAttempts++;
            console.log(`Low confidence (${avgConfidence.toFixed(2)}) for face ${this.currentFace}, attempt ${this.scanAttempts}`);
            
            if (this.scanAttempts >= this.maxScanAttempts) {
                // Provide more detailed guidance after multiple failed attempts
                alert(`Having trouble scanning the ${this.currentFace} face? Try these tips:\n\n` +
                      `1. Ensure good, even lighting\n` +
                      `2. Hold the cube steady\n` +
                      `3. Center the face in the camera view\n` +
                      `4. Make sure all stickers are clean and visible`);
                this.scanAttempts = 0; // Reset counter after showing guidance
            } else {
                alert(`Low confidence in color detection. Please ensure good lighting and try again.`);
            }
            return false;
        }
        
        // Reset scan attempts counter on successful scan
        this.scanAttempts = 0;
        
        // Update the cube state with the detected colors
        for (let i = 0; i < 9; i++) {
            this.cube.setColor(this.currentFace, i, colors[i]);
        }
        
        // Mark this face as scanned
        this.facesScanned[this.currentFace] = true;
        console.log(`Captured face ${this.currentFace}:`, colors, `(confidence: ${avgConfidence.toFixed(2)})`);
        
        // Move to the next face
        this.moveToNextFace();
        
        return true;
    }
    
    /**
     * Parse RGB string into RGB values
     * @param {string} rgbString - RGB color string
     * @returns {Array} Array of [r, g, b] values
     */
    parseRgb(rgbString) {
        const match = rgbString.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
        if (!match) return [255, 255, 255];
        return [parseInt(match[1]), parseInt(match[2]), parseInt(match[3])];
    }
    
    /**
     * Convert RGB string to color name
     * @param {string} rgbString - RGB color string (e.g., 'rgb(255, 0, 0)')
     * @returns {string} Color name
     */
    rgbStringToColor(rgbString) {
        // Extract RGB values from the string
        const match = rgbString.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
        if (!match) return 'white';
        
        const r = parseInt(match[1]);
        const g = parseInt(match[2]);
        const b = parseInt(match[3]);
        
        // Convert to HSV and determine color
        const hsvColor = this.rgbToHsv(r, g, b);
        const result = this.determineColor(hsvColor);
        return result.color;
    }
    
    /**
     * Move to the next face for scanning
     */
    moveToNextFace() {
        const faceOrder = ['up', 'right', 'front', 'down', 'left', 'back'];
        const currentIndex = faceOrder.indexOf(this.currentFace);
        
        // Find the next unscanned face
        let nextIndex = (currentIndex + 1) % faceOrder.length;
        while (nextIndex !== currentIndex && this.facesScanned[faceOrder[nextIndex]]) {
            nextIndex = (nextIndex + 1) % faceOrder.length;
        }
        
        // If we've gone full circle, all faces are scanned
        if (nextIndex === currentIndex && this.facesScanned[this.currentFace]) {
            this.completeScanning();
            return;
        }
        
        this.currentFace = faceOrder[nextIndex];
        this.updateFaceIndicator();
    }
    
    /**
     * Complete the scanning process
     */
    completeScanning() {
        this.isScanning = false;
        
        // Validate the cube state
        if (this.cube.validateState(this.cube.getState())) {
            // Show success message
            alert('Cube scanning complete! You can now solve the cube.');
        } else {
            // Show detailed error message with troubleshooting tips
            alert('The scanned cube state is invalid. This could be due to:\n\n' +
                  '1. Inconsistent lighting during scanning\n' +
                  '2. Similar colors being confused (red/orange or blue/green)\n' +
                  '3. Cube rotated incorrectly between face scans\n\n' +
                  'Please try again with these tips in mind, or input the colors manually.');
            
            // Reset the cube state to allow for a fresh scan
            this.cube.reset();
            this.resetScanProgress();
        }
    }
    
    /**
     * Check if all faces have been scanned
     * @returns {boolean} Whether all faces have been scanned
     */
    isComplete() {
        return Object.values(this.facesScanned).every(scanned => scanned);
    }
}

// Export the class
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CubeScanner;
}