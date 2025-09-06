/**
 * Rubik's Cube State Representation
 * This file handles the cube state representation, validation, and manipulation
 */

class RubiksCube {
    constructor() {
        // Initialize cube with default solved state
        this.reset();
        
        // Define face centers (these never change position)
        this.faceCenters = {
            up: 'white',
            down: 'yellow',
            front: 'red',
            back: 'orange',
            left: 'green',
            right: 'blue'
        };
        
        // Define the standard color scheme
        this.colorScheme = ['white', 'yellow', 'red', 'orange', 'blue', 'green'];
    }
    
    /**
     * Reset the cube to solved state
     */
    reset() {
        // Initialize each face with its color
        // Each face is represented as an array of 9 elements (3x3 grid)
        this.state = {
            up: Array(9).fill('white'),
            down: Array(9).fill('yellow'),
            front: Array(9).fill('red'),
            back: Array(9).fill('orange'),
            left: Array(9).fill('green'),
            right: Array(9).fill('blue')
        };
    }
    
    /**
     * Set the color of a specific cell
     * @param {string} face - The face (up, down, front, back, left, right)
     * @param {number} position - Position on the face (0-8)
     * @param {string} color - Color to set
     */
    setColor(face, position, color) {
        if (!this.state[face] || position < 0 || position > 8 || !this.colorScheme.includes(color)) {
            console.error('Invalid parameters for setColor');
            return false;
        }
        
        this.state[face][position] = color;
        return true;
    }
    
    /**
     * Get the color of a specific cell
     * @param {string} face - The face (up, down, front, back, left, right)
     * @param {number} position - Position on the face (0-8)
     * @returns {string} The color at the specified position
     */
    getColor(face, position) {
        if (!this.state[face] || position < 0 || position > 8) {
            console.error('Invalid parameters for getColor');
            return null;
        }
        
        return this.state[face][position];
    }
    
    /**
     * Get the entire state of the cube
     * @returns {Object} The current cube state
     */
    getState() {
        return JSON.parse(JSON.stringify(this.state)); // Return a deep copy
    }
    
    /**
     * Set the entire state of the cube
     * @param {Object} state - The new cube state
     */
    setState(state) {
        // Validate the state before setting
        if (this.validateState(state)) {
            this.state = JSON.parse(JSON.stringify(state)); // Deep copy
            return true;
        }
        return false;
    }
    
    /**
     * Save the current cube state to local storage with a name
     * @param {string} name - Name to identify the saved state
     * @returns {boolean} Success status
     */
    saveState(name) {
        if (!name || typeof name !== 'string') {
            return false;
        }
        
        try {
            // Get existing saved states or initialize empty object
            const savedStates = JSON.parse(localStorage.getItem('cubeSavedStates') || '{}');
            
            // Add current state with timestamp
            savedStates[name] = {
                state: this.getState(),
                timestamp: new Date().toISOString()
            };
            
            // Save back to localStorage
            localStorage.setItem('cubeSavedStates', JSON.stringify(savedStates));
            return true;
        } catch (error) {
            console.error('Error saving cube state:', error);
            return false;
        }
    }
    
    /**
     * Load a saved cube state from local storage
     * @param {string} name - Name of the saved state to load
     * @returns {boolean} Success status
     */
    loadState(name) {
        try {
            const savedStates = JSON.parse(localStorage.getItem('cubeSavedStates') || '{}');
            
            if (!savedStates[name]) {
                return false;
            }
            
            return this.setState(savedStates[name].state);
        } catch (error) {
            console.error('Error loading cube state:', error);
            return false;
        }
    }
    
    /**
     * Get all saved cube states
     * @returns {Object} Object with all saved states and their timestamps
     */
    getSavedStates() {
        try {
            return JSON.parse(localStorage.getItem('cubeSavedStates') || '{}');
        } catch (error) {
            console.error('Error getting saved states:', error);
            return {};
        }
    }
    
    /**
     * Delete a saved cube state
     * @param {string} name - Name of the saved state to delete
     * @returns {boolean} Success status
     */
    deleteSavedState(name) {
        try {
            const savedStates = JSON.parse(localStorage.getItem('cubeSavedStates') || '{}');
            
            if (!savedStates[name]) {
                return false;
            }
            
            delete savedStates[name];
            localStorage.setItem('cubeSavedStates', JSON.stringify(savedStates));
            return true;
        } catch (error) {
            console.error('Error deleting saved state:', error);
            return false;
        }
    }
    
    /**
     * Validate the cube state
     * @param {Object} state - The cube state to validate
     * @returns {Object} Object with validation result and error message if any
     */
    validateState(state = this.state) {
        // Check if all faces are present and have 9 cells each
        const faces = ['up', 'down', 'front', 'back', 'left', 'right'];
        for (const face of faces) {
            if (!state[face] || state[face].length !== 9) {
                const error = `Missing or invalid face: ${face}. Each face must have exactly 9 cells.`;
                console.error(error);
                return { isValid: false, error };
            }
        }
        
        // Count colors to ensure there are exactly 9 of each color
        const colorCount = {};
        this.colorScheme.forEach(color => colorCount[color] = 0);
        
        // Check for invalid colors
        for (const face of faces) {
            for (const color of state[face]) {
                if (!this.colorScheme.includes(color)) {
                    const error = `Invalid color detected: "${color}". Only these colors are allowed: ${this.colorScheme.join(', ')}.`;
                    console.error(error);
                    return { isValid: false, error };
                }
                colorCount[color]++;
            }
        }
        
        // Check if each color appears exactly 9 times with some tolerance
        // Allow a small margin of error (±1) for each color to account for scanning errors
        const colorErrors = [];
        
        for (const color of this.colorScheme) {
            // Allow 8-10 occurrences instead of exactly 9
            if (colorCount[color] < 8 || colorCount[color] > 10) {
                colorErrors.push(`${color}: ${colorCount[color]} (should be 9)`); 
            }
        }
        
        if (colorErrors.length > 0) {
            const error = `Invalid color distribution. A standard cube must have 9 stickers of each color:\n${colorErrors.join('\n')}`;
            console.error(error);
            return { isValid: false, error };
        }
        
        // Check if center pieces match the standard configuration
        const centerErrors = [];
        for (const face of faces) {
            if (state[face][4] !== this.faceCenters[face]) {
                centerErrors.push(`${face} face: expected ${this.faceCenters[face]}, found ${state[face][4]}`);
            }
        }
        
        if (centerErrors.length > 0) {
            const error = `Invalid center pieces. Center pieces must match the standard configuration:\n${centerErrors.join('\n')}\n\nTip: The center pieces define the color of each face and cannot be moved.`;
            console.error(error);
            return { isValid: false, error };
        }
        
        return { isValid: true };
    }
    
    /**
     * Convert the cube state to a string format that can be used by the solver
     * @returns {string} The cube state in string format
     */
    toSolverString() {
        // This format will depend on the solver algorithm used
        // For now, we'll use a simple concatenation of all faces
        let result = '';
        const faces = ['up', 'right', 'front', 'down', 'left', 'back']; // Order matters for some solvers
        
        for (const face of faces) {
            for (const color of this.state[face]) {
                // Convert colors to single-letter notation
                switch (color) {
                    case 'white': result += 'U'; break;
                    case 'yellow': result += 'D'; break;
                    case 'red': result += 'F'; break;
                    case 'orange': result += 'B'; break;
                    case 'green': result += 'L'; break;
                    case 'blue': result += 'R'; break;
                    default: result += '?';
                }
            }
        }
        
        return result;
    }
    
    /**
     * Apply a sequence of moves to the cube
     * @param {string} moves - The moves to apply in standard notation
     */
    applyMoves(moves) {
        // This will be implemented when we have the solver
        // It will parse the moves and apply them to the cube state
        console.log('Applying moves:', moves);
        // Implementation will depend on the solver's move notation
    }
}

// Export the class
if (typeof module !== 'undefined' && module.exports) {
    module.exports = RubiksCube;
}