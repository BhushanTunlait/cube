/**
 * Main Application
 * This file ties everything together and handles user interactions
 */

document.addEventListener('DOMContentLoaded', () => {
    // Initialize the cube
    const cube = new RubiksCube();
    
    // Initialize the solver
    const solver = new RubiksCubeSolver(cube);
    
    // Initialize the visualization
    const visualization = new CubeVisualization('cube-3d', cube);
    
    // Initialize the camera scanner
    const scanner = new CubeScanner(cube);
    
    // Theme toggle functionality
    const themeToggle = document.getElementById('theme-toggle');
    
    // Check for saved theme preference or respect OS preference
    const prefersDarkScheme = window.matchMedia('(prefers-color-scheme: dark)');
    
    // Check if user previously selected a theme
    const savedTheme = localStorage.getItem('theme');
    
    if (savedTheme === 'dark' || (!savedTheme && prefersDarkScheme.matches)) {
        document.documentElement.setAttribute('data-theme', 'dark');
        themeToggle.checked = true;
    }
    
    // Get DOM elements
    const colorButtons = document.querySelectorAll('.color-btn');
    const cells = document.querySelectorAll('.cell');
    const resetBtn = document.getElementById('reset-btn');
    const solveBtn = document.getElementById('solve-btn');
    const solutionSection = document.getElementById('solution-section');
    const solutionSteps = document.getElementById('solution-steps');
    const prevStepBtn = document.getElementById('prev-step');
    const nextStepBtn = document.getElementById('next-step');
    const stepCounter = document.getElementById('step-counter');
    const algorithmSelect = document.getElementById('algorithm-select');
    
    // Timer elements
    const timerDisplay = document.getElementById('timer-display');
    const timerStartBtn = document.getElementById('timer-start');
    const timerStopBtn = document.getElementById('timer-stop');
    const timerResetBtn = document.getElementById('timer-reset');
    const historyList = document.getElementById('history-list');
    const bestTimeElement = document.getElementById('best-time');
    const avg5Element = document.getElementById('avg-5');
    const avg12Element = document.getElementById('avg-12');
    
    // Camera elements
    const cameraBtn = document.getElementById('camera-btn');
    const cameraContainer = document.getElementById('camera-container');
    const cameraView = document.getElementById('camera-view');
    const captureBtn = document.getElementById('capture-btn');
    const closeCameraBtn = document.getElementById('close-camera-btn');
    
    // Save/Load elements
    const saveStateBtn = document.getElementById('save-state-btn');
    const loadStateBtn = document.getElementById('load-state-btn');
    
    // Theme already initialized above using saved preference or OS scheme
    
    // Theme toggle event listener
    themeToggle.addEventListener('change', () => {
        if (themeToggle.checked) {
            document.documentElement.setAttribute('data-theme', 'dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.setAttribute('data-theme', 'light');
            localStorage.setItem('theme', 'light');
        }
    });
    
    // Add keyboard shortcut for theme toggle (Alt+T)
    document.addEventListener('keydown', (e) => {
        if (e.altKey && e.key === 't') {
            themeToggle.checked = !themeToggle.checked;
            themeToggle.dispatchEvent(new Event('change'));
        }
    });
    
    // Current selected color
    let selectedColor = 'white';
    
    // Current step in the solution
    let currentStep = -1;
    let solutionData = null;
    
    // Timer variables
    let timerInterval;
    let startTime;
    let isRunning = false;
    let solveHistory = [];
    
    // Load solve history from local storage
    const loadSolveHistory = () => {
        const savedHistory = localStorage.getItem('solveHistory');
        if (savedHistory) {
            solveHistory = JSON.parse(savedHistory);
            updateHistoryStats();
            renderHistoryList();
        }
    };
    
    // Save solve history to local storage
    const saveSolveHistory = () => {
        localStorage.setItem('solveHistory', JSON.stringify(solveHistory));
    };
    
    // Format time in mm:ss.ms format
    const formatTime = (timeMs) => {
        const minutes = Math.floor(timeMs / 60000);
        const seconds = Math.floor((timeMs % 60000) / 1000);
        const ms = Math.floor((timeMs % 1000) / 10);
        
        return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
    };
    
    // Update timer display
    const updateTimer = () => {
        const currentTime = Date.now();
        const elapsedTime = currentTime - startTime;
        timerDisplay.textContent = formatTime(elapsedTime);
    };
    
    // Start the timer
    const startTimer = () => {
        if (!isRunning) {
            startTime = Date.now();
            timerInterval = setInterval(updateTimer, 10);
            isRunning = true;
            timerStartBtn.disabled = true;
            timerStopBtn.disabled = false;
        }
    };
    
    // Stop the timer
    const stopTimer = () => {
        if (isRunning) {
            clearInterval(timerInterval);
            isRunning = false;
            timerStartBtn.disabled = false;
            timerStopBtn.disabled = true;
            
            // Record the solve time
            const solveTime = Date.now() - startTime;
            const selectedAlgorithm = algorithmSelect.value;
            
            // Add to history
            solveHistory.unshift({
                time: solveTime,
                algorithm: selectedAlgorithm,
                date: new Date().toISOString(),
            });
            
            // Keep only the last 100 solves
            if (solveHistory.length > 100) {
                solveHistory.pop();
            }
            
            // Update stats and save
            updateHistoryStats();
            renderHistoryList();
            saveSolveHistory();
        }
    };
    
    // Reset the timer
    const resetTimer = () => {
        clearInterval(timerInterval);
        isRunning = false;
        timerDisplay.textContent = '00:00.00';
        timerStartBtn.disabled = false;
        timerStopBtn.disabled = true;
    };
    
    // Calculate average of times
    const calculateAverage = (times) => {
        if (times.length === 0) return null;
        
        // Remove best and worst times for averages
        if (times.length >= 3) {
            // Sort times
            const sortedTimes = [...times].sort((a, b) => a - b);
            // Remove best and worst
            sortedTimes.shift();
            sortedTimes.pop();
            
            // Calculate average
            const sum = sortedTimes.reduce((acc, time) => acc + time, 0);
            return sum / sortedTimes.length;
        } else {
            // Just average if less than 3 times
            const sum = times.reduce((acc, time) => acc + time, 0);
            return sum / times.length;
        }
    };
    
    // Update history statistics
    const updateHistoryStats = () => {
        if (solveHistory.length > 0) {
            // Best time
            const bestTime = Math.min(...solveHistory.map(solve => solve.time));
            bestTimeElement.textContent = formatTime(bestTime);
            
            // Average of 5
            if (solveHistory.length >= 5) {
                const last5 = solveHistory.slice(0, 5).map(solve => solve.time);
                const avg5 = calculateAverage(last5);
                avg5Element.textContent = formatTime(avg5);
            } else {
                avg5Element.textContent = '--:--';
            }
            
            // Average of 12
            if (solveHistory.length >= 12) {
                const last12 = solveHistory.slice(0, 12).map(solve => solve.time);
                const avg12 = calculateAverage(last12);
                avg12Element.textContent = formatTime(avg12);
            } else {
                avg12Element.textContent = '--:--';
            }
        } else {
            bestTimeElement.textContent = '--:--';
            avg5Element.textContent = '--:--';
            avg12Element.textContent = '--:--';
        }
    };
    
    // Render history list
    const renderHistoryList = () => {
        historyList.innerHTML = '';
        
        solveHistory.forEach((solve, index) => {
            const historyItem = document.createElement('div');
            historyItem.classList.add('history-item');
            
            const solveNumber = document.createElement('span');
            solveNumber.textContent = `#${index + 1}`;
            
            const solveTime = document.createElement('span');
            solveTime.textContent = formatTime(solve.time);
            
            const solveAlgorithm = document.createElement('span');
            let algorithmName = 'Basic';
            if (solve.algorithm === 'cfop') {
                algorithmName = 'CFOP';
            } else if (solve.algorithm === 'beginner') {
                algorithmName = 'Beginner\'s';
            } else if (solve.algorithm === 'fewest') {
                algorithmName = 'Fewest Moves';
            }
            solveAlgorithm.textContent = algorithmName;
            
            const solveDate = document.createElement('span');
            solveDate.textContent = new Date(solve.date).toLocaleString();
            
            historyItem.appendChild(solveNumber);
            historyItem.appendChild(solveTime);
            historyItem.appendChild(solveAlgorithm);
            historyItem.appendChild(solveDate);
            
            historyList.appendChild(historyItem);
        });
    };
    
    // Solution statistics elements
    const totalMovesElement = document.getElementById('total-moves');
    const solutionTimeElement = document.getElementById('solution-time');
    const algorithmUsedElement = document.getElementById('algorithm-used');
    
    // Initialize the cube input with default colors
    initializeCubeInput();
    
    // Initialize timer
    loadSolveHistory();
    
    // Timer button event listeners
    timerStartBtn.addEventListener('click', startTimer);
    timerStopBtn.addEventListener('click', stopTimer);
    timerResetBtn.addEventListener('click', resetTimer);
    
    // Save state button click event
    saveStateBtn.addEventListener('click', () => {
        // Prompt user for a name for the saved state
        const stateName = prompt('Enter a name for this cube state:');
        
        if (stateName) {
            if (cube.saveState(stateName)) {
                alert(`Cube state saved as "${stateName}"`);
            } else {
                alert('Failed to save cube state');
            }
        }
    });
    
    // Load state button click event
    loadStateBtn.addEventListener('click', () => {
        // Get all saved states
        const savedStates = cube.getSavedStates();
        
        if (Object.keys(savedStates).length === 0) {
            alert('No saved states found');
            return;
        }
        
        // Create modal for selecting a saved state
        const modal = document.createElement('div');
        modal.classList.add('saved-states-modal');
        
        const modalContent = document.createElement('div');
        modalContent.classList.add('saved-states-modal-content');
        
        const modalTitle = document.createElement('h3');
        modalTitle.textContent = 'Load Saved State';
        
        const closeBtn = document.createElement('button');
        closeBtn.classList.add('modal-close-btn');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            document.body.removeChild(modal);
        });
        
        const statesList = document.createElement('div');
        statesList.classList.add('saved-states-list');
        
        // Add each saved state to the list
        Object.entries(savedStates).forEach(([name, data]) => {
            const stateItem = document.createElement('div');
            stateItem.classList.add('saved-state-item');
            
            const stateName = document.createElement('span');
            stateName.textContent = name;
            
            const stateDate = document.createElement('span');
            stateDate.classList.add('state-date');
            stateDate.textContent = new Date(data.timestamp).toLocaleString();
            
            const loadBtn = document.createElement('button');
            loadBtn.textContent = 'Load';
            loadBtn.addEventListener('click', () => {
                if (cube.loadState(name)) {
                    // Update the visualization
                    visualization.updateFromCube();
                    visualization.render();
                    
                    // Update the cube input
                    updateCubeInput();
                    
                    // Close the modal
                    document.body.removeChild(modal);
                    
                    // Hide solution section if visible
                    solutionSection.style.display = 'none';
                } else {
                    alert('Failed to load cube state');
                }
            });
            
            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.classList.add('delete-btn');
            deleteBtn.addEventListener('click', () => {
                if (confirm(`Are you sure you want to delete "${name}"?`)) {
                    if (cube.deleteSavedState(name)) {
                        statesList.removeChild(stateItem);
                        
                        // If no more states, close the modal
                        if (statesList.children.length === 0) {
                            document.body.removeChild(modal);
                            alert('No more saved states');
                        }
                    } else {
                        alert('Failed to delete saved state');
                    }
                }
            });
            
            stateItem.appendChild(stateName);
            stateItem.appendChild(stateDate);
            stateItem.appendChild(loadBtn);
            stateItem.appendChild(deleteBtn);
            
            statesList.appendChild(stateItem);
        });
        
        modalContent.appendChild(closeBtn);
        modalContent.appendChild(modalTitle);
        modalContent.appendChild(statesList);
        
        modal.appendChild(modalContent);
        document.body.appendChild(modal);
    });
    
    // Function to update cube input from cube state
    const updateCubeInput = () => {
        const state = cube.getState();
        
        // Update each cell in the cube input
        cells.forEach(cell => {
            const face = cell.dataset.face;
            const position = parseInt(cell.dataset.position);
            
            if (state[face] && state[face][position]) {
                cell.style.backgroundColor = state[face][position];
            }
        });
    };
    
    // Keyboard shortcuts for timer
    document.addEventListener('keydown', (e) => {
        // Space bar to start/stop timer
        if (e.code === 'Space') {
            e.preventDefault(); // Prevent scrolling
            if (isRunning) {
                stopTimer();
            } else {
                startTimer();
            }
        }
        // Escape key to reset timer
        else if (e.code === 'Escape') {
            resetTimer();
        }
    });
    
    // Add event listeners
    colorButtons.forEach(btn => {
        // Set white as default selected color
        if (btn.getAttribute('data-color') === 'white') {
            btn.classList.add('selected');
            btn.setAttribute('aria-pressed', 'true');
        }
        
        // Click event
        btn.addEventListener('click', () => {
            // Deselect all color buttons
            colorButtons.forEach(b => {
                b.classList.remove('selected');
                b.setAttribute('aria-pressed', 'false');
            });
            
            // Select the clicked button
            btn.classList.add('selected');
            btn.setAttribute('aria-pressed', 'true');
            
            // Update selected color
            selectedColor = btn.getAttribute('data-color');
        });
        
        // Keyboard accessibility
        btn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                btn.click();
            }
        });
    });
    
    cells.forEach(cell => {
        // Add ARIA attributes for accessibility
        const face = cell.getAttribute('data-face');
        const position = parseInt(cell.getAttribute('data-position'));
        cell.setAttribute('role', 'button');
        cell.setAttribute('aria-label', `${face} face, position ${position}`);
        cell.setAttribute('tabindex', '0');
        
        // Click event
        cell.addEventListener('click', () => {
            // Update cell color
            cell.style.backgroundColor = selectedColor;
            cell.setAttribute('aria-description', `Color: ${selectedColor}`);
            
            // Update cube state
            cube.setColor(face, position, selectedColor);
            
            // Update visualization
            visualization.update();
        });
        
        // Keyboard accessibility
        cell.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                cell.click();
            }
        });
    });
    
    resetBtn.addEventListener('click', () => {
        // Reset cube state
        cube.reset();
        
        // Reset cube input
        initializeCubeInput();
        
        // Update visualization
        visualization.update();
        
        // Hide solution section
        solutionSection.style.display = 'none';
        
        // Reset solution data
        solutionData = null;
        currentStep = -1;
    });
    
    // Solve button click event
    solveBtn.addEventListener('click', () => {
        // Record start time for performance measurement
        const startTime = performance.now();
        
        // Get selected algorithm
        const selectedAlgorithm = algorithmSelect.value;
        
        // Get solution from solver using the selected algorithm
        const solutionData = solver.solve(selectedAlgorithm);
        
        // Calculate solution time
        const endTime = performance.now();
        const solutionTime = Math.round(endTime - startTime);
        
        if (solutionData.success) {
            // Update solution statistics
            totalMovesElement.textContent = solutionData.moves.length;
            solutionTimeElement.textContent = `${solutionTime}ms`;
            
            // Display the selected algorithm name
            let algorithmName = 'Basic';
            if (selectedAlgorithm === 'cfop') {
                algorithmName = 'CFOP';
            } else if (selectedAlgorithm === 'beginner') {
                algorithmName = 'Beginner\'s';
            } else if (selectedAlgorithm === 'fewest') {
                algorithmName = 'Fewest Moves';
            }
            algorithmUsedElement.textContent = algorithmName;
            // Show solution section
            solutionSection.style.display = 'block';
            
            // Display solution steps
            displaySolutionSteps(solutionData.steps);
            
            // Reset current step
            currentStep = -1;
            updateStepCounter();
            
            // Disable prev button initially
            prevStepBtn.disabled = true;
            nextStepBtn.disabled = false;
        } else {
            // Show error message in a more user-friendly way
            const errorMessage = solutionData.error || 'Failed to solve the cube';
            
            // Create a modal for the error message
            const errorModal = document.createElement('div');
            errorModal.className = 'error-modal';
            
            const modalContent = document.createElement('div');
            modalContent.className = 'error-modal-content';
            
            const closeBtn = document.createElement('span');
            closeBtn.className = 'error-close-btn';
            closeBtn.innerHTML = '&times;';
            closeBtn.onclick = function() {
                document.body.removeChild(errorModal);
            };
            
            const title = document.createElement('h3');
            title.textContent = 'Validation Error';
            
            const message = document.createElement('p');
            message.innerHTML = errorMessage.replace(/\n/g, '<br>');
            
            const helpText = document.createElement('p');
            helpText.className = 'error-help-text';
            helpText.textContent = 'Please check your cube input and try again.';
            
            modalContent.appendChild(closeBtn);
            modalContent.appendChild(title);
            modalContent.appendChild(message);
            modalContent.appendChild(helpText);
            errorModal.appendChild(modalContent);
            
            document.body.appendChild(errorModal);
        }
    });
    
    prevStepBtn.addEventListener('click', () => {
        if (currentStep > 0) {
            // Disable buttons during animation
            prevStepBtn.disabled = true;
            nextStepBtn.disabled = true;
            
            // Get the previous move
            const prevMove = solutionData.steps[currentStep].move;
            
            // Determine the inverse move
            let inverseMove = prevMove;
            if (prevMove.includes("'")) {
                // If it's a counterclockwise move, make it clockwise
                inverseMove = prevMove.replace("'", "");
            } else if (prevMove.includes("2")) {
                // If it's a double move, keep it as is (double moves are their own inverse)
                inverseMove = prevMove;
            } else {
                // If it's a clockwise move, make it counterclockwise
                inverseMove = prevMove + "'";
            }
            
            // Animate the inverse move
            visualization.animateMove(inverseMove, () => {
                currentStep--;
                updateActiveStep();
                updateStepCounter();
                
                // Re-enable buttons
                nextStepBtn.disabled = false;
                
                // Keep prev button disabled if at first step
                if (currentStep === 0) {
                    prevStepBtn.disabled = true;
                } else {
                    prevStepBtn.disabled = false;
                }
            });
        }
    });
    
    nextStepBtn.addEventListener('click', () => {
        if (solutionData && solutionData.steps && currentStep < solutionData.steps.length - 1) {
            // Disable buttons during animation
            prevStepBtn.disabled = true;
            nextStepBtn.disabled = true;
            
            // Get the next move
            const nextMove = solutionData.steps[currentStep + 1].move;
            
            // Animate the move
            visualization.animateMove(nextMove, () => {
                currentStep++;
                updateActiveStep();
                updateStepCounter();
                
                // Re-enable buttons
                prevStepBtn.disabled = false;
                
                // Keep next button disabled if at last step
                if (currentStep === solutionData.steps.length - 1) {
                    nextStepBtn.disabled = true;
                } else {
                    nextStepBtn.disabled = false;
                }
            });
        }
    });
    
    /**
     * Initialize the cube input with default colors
     */
    function initializeCubeInput() {
        cells.forEach(cell => {
            const face = cell.getAttribute('data-face');
            const position = parseInt(cell.getAttribute('data-position'));
            const color = cube.getColor(face, position);
            cell.style.backgroundColor = color;
        });
        
        // Select white color by default
        colorButtons.forEach(btn => {
            btn.classList.remove('selected');
            if (btn.getAttribute('data-color') === 'white') {
                btn.classList.add('selected');
            }
        });
        selectedColor = 'white';
    }
    
    /**
     * Display solution steps
     * @param {Array} steps - Array of solution steps
     */
    function displaySolutionSteps(steps) {
        // Clear previous steps
        solutionSteps.innerHTML = '';
        
        // Group steps by description
        const groupedSteps = [];
        let currentGroup = null;
        
        steps.forEach((step, index) => {
            if (!currentGroup || currentGroup.description !== step.description) {
                // Start a new group
                currentGroup = {
                    description: step.description,
                    moves: [step.move],
                    startIndex: index,
                    endIndex: index
                };
                groupedSteps.push(currentGroup);
            } else {
                // Add to existing group
                currentGroup.moves.push(step.move);
                currentGroup.endIndex = index;
            }
        });
        
        // Add each group as a step
        groupedSteps.forEach((group, groupIndex) => {
            const stepElement = document.createElement('div');
            stepElement.classList.add('step-group');
            stepElement.setAttribute('data-start-step', group.startIndex);
            stepElement.setAttribute('data-end-step', group.endIndex);
            
            // Create the move notation display
            const movesText = group.moves.join(' ');
            
            stepElement.innerHTML = `
                <div class="step-header">
                    <strong>Step ${groupIndex + 1}:</strong> ${movesText}
                </div>
                <div class="step-description">
                    <span>${group.description}</span>
                </div>
                <div class="step-moves">
                    ${group.moves.map((move, i) => 
                        `<span class="move" data-step="${group.startIndex + i}">${move}</span>`
                    ).join(' ')}
                </div>
            `;
            
            // Add click handler for individual moves
            stepElement.querySelectorAll('.move').forEach(moveEl => {
                moveEl.addEventListener('click', () => {
                    const stepIndex = parseInt(moveEl.getAttribute('data-step'));
                    if (stepIndex !== currentStep) {
                        // Disable buttons during animation
                        prevStepBtn.disabled = true;
                        nextStepBtn.disabled = true;
                        
                        // Determine moves to animate
                        let movesToAnimate = [];
                        let moveIndices = [];
                        
                        if (stepIndex > currentStep) {
                            // Moving forward
                            for (let i = currentStep + 1; i <= stepIndex; i++) {
                                movesToAnimate.push(steps[i].move);
                                moveIndices.push(i);
                            }
                        } else {
                            // Moving backward
                            for (let i = currentStep; i > stepIndex; i--) {
                                // Determine the inverse move
                                let move = steps[i].move;
                                let inverseMove = move;
                                if (move.includes("'")) {
                                    inverseMove = move.replace("'", "");
                                } else if (move.includes("2")) {
                                    inverseMove = move;
                                } else {
                                    inverseMove = move + "'";
                                }
                                movesToAnimate.push(inverseMove);
                                moveIndices.push(i - 1);
                            }
                        }
                        
                        // Animate the sequence
                        animateSequence(movesToAnimate, moveIndices, stepIndex);
                    }
                });
            });
            
            solutionSteps.appendChild(stepElement);
        });
        
        // Add a button to animate the entire solution
        const animateAllBtn = document.createElement('button');
        animateAllBtn.classList.add('animate-all-btn');
        animateAllBtn.textContent = 'Animate Full Solution';
        animateAllBtn.addEventListener('click', () => {
            // Reset to beginning
            if (currentStep !== -1) {
                // Determine inverse moves to get back to start
                const inverseMoves = [];
                for (let i = currentStep; i >= 0; i--) {
                    let move = steps[i].move;
                    let inverseMove = move;
                    if (move.includes("'")) {
                        inverseMove = move.replace("'", "");
                    } else if (move.includes("2")) {
                        inverseMove = move;
                    } else {
                        inverseMove = move + "'";
                    }
                    inverseMoves.push(inverseMove);
                }
                
                // Animate back to start, then animate full solution
                visualization.animateSequence(inverseMoves, () => {
                    currentStep = -1;
                    updateStepCounter();
                    updateActiveStep();
                    
                    // Now animate the full solution
                    const allMoves = steps.map(step => step.move);
                    const allIndices = steps.map((_, i) => i);
                    animateSequence(allMoves, allIndices, steps.length - 1);
                });
            } else {
                // Already at start, just animate full solution
                const allMoves = steps.map(step => step.move);
                const allIndices = steps.map((_, i) => i);
                animateSequence(allMoves, allIndices, steps.length - 1);
            }
        });
        
        solutionSteps.appendChild(animateAllBtn);
    }
    
    /**
     * Animate a sequence of moves and update the current step
     * @param {Array} moves - Array of moves to animate
     * @param {Array} indices - Array of step indices corresponding to the moves
     * @param {number} finalStep - The final step index after animation
     */
    function animateSequence(moves, indices, finalStep) {
        // Disable navigation buttons during animation
        prevStepBtn.disabled = true;
        nextStepBtn.disabled = true;
        
        // Animate the sequence
        let currentIndex = 0;
        
        function animateNext() {
            if (currentIndex < moves.length) {
                const move = moves[currentIndex];
                visualization.animateMove(move, () => {
                    // Update current step after each move
                    currentStep = indices[currentIndex];
                    updateStepCounter();
                    updateActiveStep();
                    
                    // Animate next move
                    currentIndex++;
                    animateNext();
                });
            } else {
                // All moves complete
                currentStep = finalStep;
                updateStepCounter();
                updateActiveStep();
                
                // Re-enable navigation buttons
                prevStepBtn.disabled = currentStep === 0;
                nextStepBtn.disabled = currentStep === solutionData.steps.length - 1;
            }
        }
        
        // Start animation
        animateNext();
    }
    
    /**
     * Update the active step in the solution
     */
    function updateActiveStep() {
        // Remove active class from all moves
        document.querySelectorAll('.move').forEach(move => {
            move.style.backgroundColor = '';
            move.style.color = '';
        });
        
        // Add active class to current move
        if (currentStep >= 0) {
            const activeMove = document.querySelector(`.move[data-step="${currentStep}"]`);
            if (activeMove) {
                activeMove.style.backgroundColor = 'var(--accent-color, #007bff)';
                activeMove.style.color = 'white';
                
                // Find the parent step-group
                const parentGroup = activeMove.closest('.step-group');
                if (parentGroup) {
                    // Scroll to the parent group
                    parentGroup.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        }
    }
    
    /**
     * Update the step counter
     */
    function updateStepCounter() {
        if (solutionData && solutionData.steps) {
            const total = solutionData.steps.length;
            const current = currentStep + 1;
            stepCounter.textContent = `Step ${current > 0 ? current : 0}/${total}`;
        } else {
            stepCounter.textContent = 'Step 0/0';
        }
    }
    
    // Select white color by default
    colorButtons[0].click();
    
    // Camera scanner functionality
    cameraBtn.addEventListener('click', async () => {
        // Show camera container
        cameraContainer.style.display = 'block';
        
        // Initialize camera
        const success = await scanner.initialize('camera-view');
        if (success) {
            scanner.startScanning();
        }
    });
    
    captureBtn.addEventListener('click', () => {
        // Capture the current face
        const success = scanner.captureFace();
        if (success) {
            // Update the cube input display
            updateCubeInputFromState();
            
            // Update visualization
            visualization.update();
            
            // If all faces are scanned, close the camera
            if (scanner.isComplete()) {
                closeCameraScanner();
            }
        }
    });
    
    closeCameraBtn.addEventListener('click', () => {
        closeCameraScanner();
    });
    
    /**
     * Close the camera scanner
     */
    function closeCameraScanner() {
        scanner.stopScanning();
        cameraContainer.style.display = 'none';
    }
    
    /**
     * Update the cube input display from the current cube state
     */
    function updateCubeInputFromState() {
        cells.forEach(cell => {
            const face = cell.getAttribute('data-face');
            const position = parseInt(cell.getAttribute('data-position'));
            const color = cube.getColor(face, position);
            cell.style.backgroundColor = color;
        });
    }
});

// Camera scanner script is loaded in index.html