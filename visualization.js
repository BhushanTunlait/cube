/**
 * Rubik's Cube 3D Visualization
 * This file handles the 3D visualization of the Rubik's cube using Three.js
 */

class CubeVisualization {
    constructor(containerId, cube) {
        this.containerId = containerId;
        this.cube = cube;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.cubeGroup = null;
        this.cubelets = [];
        
        // Color mapping
        this.colorMap = {
            'white': 0xffffff,
            'yellow': 0xffff00,
            'red': 0xff0000,
            'orange': 0xff8800,
            'blue': 0x0000ff,
            'green': 0x00ff00
        };
        
        // Initialize the visualization
        this.init();
    }
    
    /**
     * Initialize the 3D visualization
     */
    init() {
        const container = document.getElementById(this.containerId);
        if (!container) {
            console.error(`Container with ID ${this.containerId} not found`);
            return;
        }
        
        // Get container dimensions
        const width = container.clientWidth;
        const height = container.clientHeight;
        
        // Create scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xf0f0f0);
        
        // Create camera
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(5, 5, 7);
        this.camera.lookAt(0, 0, 0);
        
        // Create renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        container.appendChild(this.renderer.domElement);
        
        // Add orbit controls
        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.25;
        
        // Add lights
        const ambientLight = new THREE.AmbientLight(0x888888);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(1, 1, 1);
        this.scene.add(directionalLight);
        
        // Create cube group
        this.cubeGroup = new THREE.Group();
        this.scene.add(this.cubeGroup);
        
        // Create the cube
        this.createCube();
        
        // Start animation loop
        this.animate();
        
        // Handle window resize
        window.addEventListener('resize', () => this.onWindowResize());
    }
    
    /**
     * Create the 3D Rubik's cube
     */
    createCube() {
        // Clear existing cubelets
        while (this.cubeGroup.children.length > 0) {
            this.cubeGroup.remove(this.cubeGroup.children[0]);
        }
        this.cubelets = [];
        
        // Cubelet size and spacing
        const size = 0.95;
        const spacing = 0.05;
        const totalSize = size + spacing;
        
        // Create 27 cubelets (3x3x3)
        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                for (let z = -1; z <= 1; z++) {
                    // Skip the center cubelet (invisible)
                    if (x === 0 && y === 0 && z === 0) continue;
                    
                    const cubelet = this.createCubelet(size);
                    cubelet.position.set(x * totalSize, y * totalSize, z * totalSize);
                    
                    // Store position information
                    cubelet.userData = {
                        originalPosition: new THREE.Vector3(x, y, z)
                    };
                    
                    this.cubeGroup.add(cubelet);
                    this.cubelets.push(cubelet);
                }
            }
        }
        
        // Update colors based on cube state
        this.updateColors();
    }
    
    /**
     * Create a single cubelet
     * @param {number} size - Size of the cubelet
     * @returns {THREE.Group} The cubelet group
     */
    createCubelet(size) {
        const cubelet = new THREE.Group();
        
        // Create the black base cube
        const geometry = new THREE.BoxGeometry(size, size, size);
        const material = new THREE.MeshPhongMaterial({ color: 0x000000 });
        const cube = new THREE.Mesh(geometry, material);
        cubelet.add(cube);
        
        // Create colored faces
        const faceSize = size * 0.85;
        const faceOffset = size / 2 * 1.01; // Slightly offset to avoid z-fighting
        
        // Define face directions
        const faces = [
            { dir: 'right', position: [faceOffset, 0, 0], rotation: [0, Math.PI / 2, 0] },
            { dir: 'left', position: [-faceOffset, 0, 0], rotation: [0, -Math.PI / 2, 0] },
            { dir: 'up', position: [0, faceOffset, 0], rotation: [-Math.PI / 2, 0, 0] },
            { dir: 'down', position: [0, -faceOffset, 0], rotation: [Math.PI / 2, 0, 0] },
            { dir: 'front', position: [0, 0, faceOffset], rotation: [0, 0, 0] },
            { dir: 'back', position: [0, 0, -faceOffset], rotation: [0, Math.PI, 0] }
        ];
        
        // Create each face
        const faceMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });
        const faceGeometry = new THREE.PlaneGeometry(faceSize, faceSize);
        
        faces.forEach(face => {
            const faceMesh = new THREE.Mesh(faceGeometry, faceMaterial.clone());
            faceMesh.position.set(...face.position);
            faceMesh.rotation.set(...face.rotation);
            faceMesh.userData = { faceDir: face.dir };
            cubelet.add(faceMesh);
        });
        
        return cubelet;
    }
    
    /**
     * Update the colors of the cube based on the current state
     */
    updateColors() {
        if (!this.cube) return;
        
        const state = this.cube.getState();
        
        // Map from face direction to state face name
        const faceMap = {
            'up': 'up',
            'down': 'down',
            'front': 'front',
            'back': 'back',
            'left': 'left',
            'right': 'right'
        };
        
        // Update each cubelet
        this.cubelets.forEach(cubelet => {
            const pos = cubelet.userData.originalPosition;
            
            // For each face of the cubelet
            cubelet.children.forEach(child => {
                if (!child.userData.faceDir) return;
                
                const faceDir = child.userData.faceDir;
                let color = 0x333333; // Default gray for internal faces
                
                // Determine if this face is on the outside of the cube
                let isExternalFace = false;
                let faceIndex = -1;
                
                switch (faceDir) {
                    case 'right':
                        isExternalFace = pos.x === 1;
                        if (isExternalFace) {
                            // Calculate index in the right face (0-8)
                            faceIndex = (1 - pos.y) * 3 + (1 - pos.z);
                        }
                        break;
                    case 'left':
                        isExternalFace = pos.x === -1;
                        if (isExternalFace) {
                            // Calculate index in the left face (0-8)
                            faceIndex = (1 - pos.y) * 3 + (1 + pos.z);
                        }
                        break;
                    case 'up':
                        isExternalFace = pos.y === 1;
                        if (isExternalFace) {
                            // Calculate index in the up face (0-8)
                            faceIndex = (1 - pos.z) * 3 + (1 + pos.x);
                        }
                        break;
                    case 'down':
                        isExternalFace = pos.y === -1;
                        if (isExternalFace) {
                            // Calculate index in the down face (0-8)
                            faceIndex = (1 + pos.z) * 3 + (1 + pos.x);
                        }
                        break;
                    case 'front':
                        isExternalFace = pos.z === 1;
                        if (isExternalFace) {
                            // Calculate index in the front face (0-8)
                            faceIndex = (1 - pos.y) * 3 + (1 + pos.x);
                        }
                        break;
                    case 'back':
                        isExternalFace = pos.z === -1;
                        if (isExternalFace) {
                            // Calculate index in the back face (0-8)
                            faceIndex = (1 - pos.y) * 3 + (1 - pos.x);
                        }
                        break;
                }
                
                if (isExternalFace && faceIndex >= 0 && faceIndex < 9) {
                    const stateFace = faceMap[faceDir];
                    const colorName = state[stateFace][faceIndex];
                    color = this.colorMap[colorName] || 0x333333;
                }
                
                // Update the face color
                child.material.color.setHex(color);
            });
        });
    }
    
    /**
     * Animation loop
     */
    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
    
    /**
     * Handle window resize
     */
    onWindowResize() {
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        const width = container.clientWidth;
        const height = container.clientHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }
    
    /**
     * Update the visualization based on the current cube state
     */
    update() {
        this.updateColors();
    }
    
    /**
     * Animate a cube move
     * @param {string} move - The move in standard notation (e.g., "R", "U'", "F2")
     * @param {function} callback - Callback function to call when animation completes
     */
    animateMove(move, callback) {
        // Parse the move notation
        const face = move.charAt(0).toLowerCase();
        const direction = move.includes("'") ? -1 : 1;
        const double = move.includes("2");
        const angle = (Math.PI / 2) * direction * (double ? 2 : 1);
        
        // Map face to axis and direction
        let axis, layerIndex;
        
        switch (face) {
            case 'r': // Right face
                axis = 'x';
                layerIndex = 1;
                break;
            case 'l': // Left face
                axis = 'x';
                layerIndex = -1;
                break;
            case 'u': // Up face
                axis = 'y';
                layerIndex = 1;
                break;
            case 'd': // Down face
                axis = 'y';
                layerIndex = -1;
                break;
            case 'f': // Front face
                axis = 'z';
                layerIndex = 1;
                break;
            case 'b': // Back face
                axis = 'z';
                layerIndex = -1;
                break;
            default:
                console.error('Invalid move:', move);
                if (callback) callback();
                return;
        }
        
        // Select cubelets that belong to the moving face
        const movingCubelets = this.cubelets.filter(cubelet => {
            const pos = cubelet.userData.originalPosition;
            switch (axis) {
                case 'x': return Math.round(pos.x) === layerIndex;
                case 'y': return Math.round(pos.y) === layerIndex;
                case 'z': return Math.round(pos.z) === layerIndex;
            }
        });
        
        // Create a group for the moving face
        const moveGroup = new THREE.Group();
        this.scene.add(moveGroup);
        
        // Add selected cubelets to the move group
        movingCubelets.forEach(cubelet => {
            // Store the original parent and position
            cubelet.userData.originalParent = cubelet.parent;
            cubelet.userData.originalWorldPosition = cubelet.getWorldPosition(new THREE.Vector3());
            
            // Remove from original parent and add to move group
            this.cubeGroup.remove(cubelet);
            moveGroup.add(cubelet);
        });
        
        // Animation parameters
        const duration = 500; // milliseconds
        const startTime = Date.now();
        
        // Animation function
        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // Apply easing for smoother animation
            const easedProgress = 0.5 - 0.5 * Math.cos(progress * Math.PI);
            
            // Set rotation based on progress
            const currentAngle = angle * easedProgress;
            moveGroup.rotation[axis] = currentAngle;
            
            // Continue animation if not complete
            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                // Animation complete, restore cubelets to main group
                while (moveGroup.children.length > 0) {
                    const cubelet = moveGroup.children[0];
                    moveGroup.remove(cubelet);
                    this.cubeGroup.add(cubelet);
                    
                    // Update the cubelet's position in the cube
                    const pos = cubelet.userData.originalPosition.clone();
                    
                    // Apply rotation to the position
                    if (axis === 'x') {
                        const newY = Math.round(Math.cos(angle) * pos.y - Math.sin(angle) * pos.z);
                        const newZ = Math.round(Math.sin(angle) * pos.y + Math.cos(angle) * pos.z);
                        pos.y = newY;
                        pos.z = newZ;
                    } else if (axis === 'y') {
                        const newX = Math.round(Math.cos(angle) * pos.x + Math.sin(angle) * pos.z);
                        const newZ = Math.round(-Math.sin(angle) * pos.x + Math.cos(angle) * pos.z);
                        pos.x = newX;
                        pos.z = newZ;
                    } else if (axis === 'z') {
                        const newX = Math.round(Math.cos(angle) * pos.x - Math.sin(angle) * pos.y);
                        const newY = Math.round(Math.sin(angle) * pos.x + Math.cos(angle) * pos.y);
                        pos.x = newX;
                        pos.y = newY;
                    }
                    
                    cubelet.userData.originalPosition = pos;
                }
                
                // Remove the move group
                this.scene.remove(moveGroup);
                
                // Update colors
                this.updateColors();
                
                // Call the callback
                if (callback) callback();
            }
        };
        
        // Start animation
        animate();
    }
    
    /**
     * Animate a sequence of moves
     * @param {Array} moves - Array of moves in standard notation
     * @param {function} callback - Callback function to call when all animations complete
     */
    animateSequence(moves, callback) {
        if (!moves || moves.length === 0) {
            if (callback) callback();
            return;
        }
        
        const move = moves[0];
        const remainingMoves = moves.slice(1);
        
        this.animateMove(move, () => {
            if (remainingMoves.length > 0) {
                this.animateSequence(remainingMoves, callback);
            } else {
                if (callback) callback();
            }
        });
    }
}

// Export the class
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CubeVisualization;
}