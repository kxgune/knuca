class ExpertSystem {
    constructor() {
        this.experts = {};
        this.defects = {};
        this.evaluations = {};
        this.nextExpertId = 1;
        this.nextDefectId = 1;
        this.allIterationResults = []; 
        this.initialExperts = {}; 

        this.dataTable = document.getElementById('data-table');
        this.evaluationsBody = document.getElementById('evaluations-body');
        this.defectNamesRow = document.getElementById('defect-names-row');
        this.calculationSteps = document.getElementById('calculation-steps');
        this.finalResultMessage = document.getElementById('final-result-message');
    }

    addExpert(surname, name, age) {
        const id = `h${this.nextExpertId++}`;
        const newExpert = { id, surname, name, age };
        this.experts[id] = newExpert;
        this.initialExperts[id] = { ...newExpert }; 

        this.evaluations[id] = {};
        Object.keys(this.defects).forEach(dId => {
            this.evaluations[id][dId] = 0.0;
        });

        this.renderTable();
    }
    
    removeExpertFromActiveList(eId) {
        delete this.experts[eId];
        delete this.evaluations[eId];
    }
    
    removeExpert(eId) {
        this.removeExpertFromActiveList(eId);
        this.renderTable();
    }

    addDefect(description) {
        const id = `m${this.nextDefectId++}`;
        this.defects[id] = { id, name: description };

        Object.keys(this.experts).forEach(eId => {
            if (!this.evaluations[eId]) this.evaluations[eId] = {};
            this.evaluations[eId][id] = 0.0;
        });

        this.renderTable();
    }

    removeDefect(dId) {
        delete this.defects[dId];
        
        Object.keys(this.experts).forEach(eId => {
            if (this.evaluations[eId] && this.evaluations[eId][dId] !== undefined) {
                delete this.evaluations[eId][dId];
            }
        });

        this.renderTable();
    }

    updateEvaluation(expertId, defectId, value) {
        const numericValue = parseFloat(value);
        if (!isNaN(numericValue) && numericValue >= 0 && numericValue <= 1) {
            if (!this.evaluations[expertId]) this.evaluations[expertId] = {};
            this.evaluations[expertId][defectId] = numericValue;
        }
    }

    renderTable() {
        this.renderTableHeaders();
        this.renderTableBody();
    }

    renderTableHeaders() {
        const defects = Object.keys(this.defects);
        let headerHtml = '<th>Експерт</th><th>Дії</th>';

        defects.forEach(dId => {
            const defectName = this.defects[dId].name;
            const shortName = defectName.substring(0, 15) + (defectName.length > 15 ? '...' : '');

            headerHtml += `<th title="${defectName}">
                ${shortName}
                <span class="action-icon" style="font-size: 0.8em; color: #dc3545;" onclick="system.removeDefect('${dId}')">
                    [x]
                </span>
            </th>`;
        });

        this.defectNamesRow.innerHTML = headerHtml;
    }

    renderTableBody() {
        this.evaluationsBody.innerHTML = '';
        const expertIds = Object.keys(this.experts); 
        const defectIds = Object.keys(this.defects);

        expertIds.forEach(eId => {
            const expert = this.experts[eId];
            
            if (!this.evaluations[eId]) return;

            let rowHtml = `
                <tr>
                    <td>${expert.surname} ${expert.name.substring(0, 1)}.</td>
                    <td>
                        <span class="action-icon" onclick="system.removeExpert('${eId}')">Видалити</span>
                    </td>
            `;

            defectIds.forEach(dId => {
                const value = this.evaluations[eId][dId] !== undefined ? this.evaluations[eId][dId] : 0.0;
                
                rowHtml += `
                    <td>
                        <input type="number" 
                               min="0" max="1" step="0.01" 
                               value="${value.toFixed(2)}" 
                               onchange="system.updateEvaluation('${eId}', '${dId}', this.value)">
                    </td>
                `;
            });

            rowHtml += '</tr>';
            this.evaluationsBody.innerHTML += rowHtml;
        });
    }

    calculateCompetence(evaluations, K, N, activeExpertIds) {
        const expertIds = activeExpertIds; 
        const defectIds = Object.keys(this.defects); 

        if (K < 1 || N < 1) return {}; 

        const avgDefectScores = {}; 
        defectIds.forEach(dId => {
            const sum = expertIds.reduce((acc, eId) => {
                const expertEvaluation = evaluations[eId] && evaluations[eId][dId] !== undefined 
                    ? evaluations[eId][dId] 
                    : 0; 
                return acc + expertEvaluation;
            }, 0);
            avgDefectScores[dId] = sum / K;
        });
        
        const absoluteDeviations = {};
        expertIds.forEach(eId => {
            absoluteDeviations[eId] = {};
            defectIds.forEach(dId => {
                const expertEvaluation = evaluations[eId] && evaluations[eId][dId] !== undefined ? evaluations[eId][dId] : 0;
                absoluteDeviations[eId][dId] = Math.abs(expertEvaluation - avgDefectScores[dId]);
            });
        });

        const avgDeviations = {};
        expertIds.forEach(eId => {
            const sumAbsDev = defectIds.reduce((acc, dId) => {
                return acc + absoluteDeviations[eId][dId];
            }, 0);
            avgDeviations[eId] = sumAbsDev / N;
        });

        const competenceWeights = {};
        let sumCk = 0;
        expertIds.forEach(eId => {
            const delta = avgDeviations[eId];
            const Ck = delta !== 0 ? 1 / delta : 9999; 
            competenceWeights[eId] = { 
                Ck, 
                avgDeviation: delta,
                absoluteDeviations: absoluteDeviations[eId] 
            };
            sumCk += Ck;
        });

        expertIds.forEach(eId => {
            const weight = sumCk !== 0 ? competenceWeights[eId].Ck / sumCk : 0;
            competenceWeights[eId].weight = weight;
        });

        return { competenceWeights, avgDefectScores };
    }

    getRankedEvals(evalsArray) {
        const evalsWithId = evalsArray.map(item => ({ id: item.id, value: item.value }));
        
        evalsWithId.sort((a, b) => a.value - b.value); 

        const ranked = [];
        let Tt = 0; 

        for (let i = 0; i < evalsWithId.length; i++) {
            let j = i;
            while (j < evalsWithId.length - 1 && evalsWithId[j].value === evalsWithId[j + 1].value) {
                j++;
            }
            const t = j - i + 1;

            if (t > 1) {
                const avgRank = (i + 1 + j + 1) / 2;
                Tt += (t * t * t - t);

                for (let k = i; k <= j; k++) {
                    ranked.push({ id: evalsWithId[k].id, rank: avgRank });
                }
                i = j; 
            } else {
                ranked.push({ id: evalsWithId[i].id, rank: i + 1 });
            }
        }
        return { ranked, Tt };
    }
    
    calculateConsistency(evaluations, K, N, activeExpertIds) {
        const expertIds = activeExpertIds; 
        const defectIds = Object.keys(this.defects);
        const ranksMatrix = {};
        let totalTt = 0;

        if (K < 2 || N < 2) return { F: 0, W: 0, S: 0, ranksMatrix: {}, sumOfRanks: {}, totalRanksSum: 0, meanRankSumTotal: 0, isConsistent: false };

        expertIds.forEach(eId => {
            const evalsArray = defectIds.map(dId => ({ 
                id: dId, 
                value: evaluations[eId] && evaluations[eId][dId] !== undefined ? evaluations[eId][dId] : 0 
            }));
            const { ranked, Tt } = this.getRankedEvals(evalsArray); 
            
            ranksMatrix[eId] = {};
            ranked.forEach(item => {
                ranksMatrix[eId][item.id] = item.rank;
            });
            totalTt += Tt;
        });

        const sumOfRanks = {}; 
        defectIds.forEach(dId => {
            const sum = expertIds.reduce((acc, eId) => acc + (ranksMatrix[eId][dId] || 0), 0);
            sumOfRanks[dId] = sum;
        });

        const totalRanksSum = defectIds.reduce((acc, dId) => acc + sumOfRanks[dId], 0);
        const meanRankSumTotal = totalRanksSum / N;
        
        const S = defectIds.reduce((acc, dId) => {
            return acc + Math.pow(sumOfRanks[dId] - meanRankSumTotal, 2);
        }, 0);
        
        const denominator = (K * K * (N * N * N - N) - K * totalTt);
        const W = denominator !== 0 ? (12 * S) / denominator : 0;
        
        const F = W < 1 ? ((K - 1) * W) / (1 - W) : 9999; 
        
        const isConsistent = W > 0.5 || F > 2.0; 
        
        return { 
            F, 
            W, 
            S, 
            ranksMatrix, 
            sumOfRanks,
            totalRanksSum,      
            meanRankSumTotal,   
            isConsistent 
        };
    }

    startCalculation() {
        let activeExperts = JSON.parse(JSON.stringify(this.initialExperts));
        let activeEvaluations = JSON.parse(JSON.stringify(this.evaluations));
        const MAX_ITERATIONS = Object.keys(activeExperts).length; 

        let iteration = 0;
        let isConsistent = false;
        let lastResult = null;
        this.allIterationResults = [];

        if (Object.keys(activeExperts).length < 2 || Object.keys(this.defects).length < 2) {
            this.finalResultMessage.innerHTML = '<p style="color: red; font-weight: bold;">Узгодженість неможлива. Потрібно мінімум 2 експерти та 2 дефекти.</p>';
            this.calculationSteps.innerHTML = '';
            return;
        }

        this.calculationSteps.innerHTML = '';
        this.finalResultMessage.innerHTML = '';
        
        do {
            iteration++;
            const activeExpertIds = Object.keys(activeExperts); 
            const K = activeExpertIds.length;
            const N = Object.keys(this.defects).length;
            
            if (K < 2) {
                 isConsistent = true; 
                 break;
            }

            const { competenceWeights, avgDefectScores } = this.calculateCompetence(activeEvaluations, K, N, activeExpertIds);
            
            const consistencyResults = this.calculateConsistency(activeEvaluations, K, N, activeExpertIds);
            
            lastResult = {
                ...consistencyResults,
                competenceWeights: competenceWeights,
                avgDefectScores: avgDefectScores, 
                iteration: iteration,
                expertsInIteration: activeExpertIds.map(eId => activeExperts[eId].surname)
            };

            this.allIterationResults.push(lastResult);
            isConsistent = lastResult.isConsistent;

            if (!isConsistent) {
                let expertToRemoveId = null;
                let minWeightWk = 99999; 

                Object.keys(competenceWeights).forEach(eId => {
                    const weightWk = competenceWeights[eId] ? competenceWeights[eId].weight : 0;
                    
                    if (weightWk < minWeightWk) { 
                        minWeightWk = weightWk;
                        expertToRemoveId = eId;
                    }
                });

                if (expertToRemoveId) {
                    const removedExpertName = activeExperts[expertToRemoveId].surname;
                    delete activeExperts[expertToRemoveId];
                    delete activeEvaluations[expertToRemoveId];
                    
                    lastResult.removedExpert = { 
                        id: expertToRemoveId, 
                        name: removedExpertName, 
                        wk: minWeightWk.toFixed(4) 
                    };
                }
            }

        } while (!isConsistent && iteration < MAX_ITERATIONS);

        this.displayDetailedSteps(Object.keys(this.initialExperts).length, Object.keys(this.defects).length);

        this.displayResults(lastResult, isConsistent);
    }
    
    displayDetailedSteps(initialK, N) {
        const stepsDiv = this.calculationSteps;
        const allIterationResults = this.allIterationResults;
        const defectIds = Object.keys(this.defects);

        let stepsHtml = `<h3>Проміжні Кроки Розрахунку</h3>`;

        allIterationResults.forEach((result) => {
            const { W, S, totalRanksSum, meanRankSumTotal, competenceWeights, iteration, removedExpert, sumOfRanks, ranksMatrix, avgDefectScores } = result;
            
            const currentK = Object.keys(competenceWeights).length;
            const activeExpertIds = Object.keys(competenceWeights);

            stepsHtml += `<div style="border: 1px solid #ccc; padding: 10px; margin-bottom: 15px; border-radius: 4px;">`;
            stepsHtml += `<h4>Ітерація №${iteration} (Експертів: ${currentK}, Дефектів: ${N})</h4>`;
            
            
            stepsHtml += '<p style="font-weight: bold; margin-bottom: 5px; margin-top: 10px;">Розрахунок Компетентності:</p>';
            
            stepsHtml += `
                <table style="width: 100%; border-collapse: collapse; font-size: 0.9em; margin-bottom: 10px;">
                    <thead>
                        <tr style="background-color: #f1f1f1; border-bottom: 1px solid #ddd;">
                            <th style="padding: 5px; text-align: left;">Експерт</th>
                            <th style="padding: 5px;">Середнє Відхилення</th>
                            <th style="padding: 5px;">Коеф. Компетентності</th>
                            <th style="padding: 5px;">Вага Експерта</th>
                        </tr>
                    </thead>
                    <tbody>
            `; 
            
            const sortedExpertIds = Object.keys(competenceWeights).sort((a, b) => 
                competenceWeights[b].weight - competenceWeights[a].weight
            );
            
            sortedExpertIds.forEach(eId => {
                const expertObject = this.initialExperts[eId]; 
                const expertName = expertObject ? `${expertObject.surname} ${expertObject.name.substring(0, 1)}.` : `Невідомий`;
                
                const data = competenceWeights[eId];
                
                stepsHtml += `
                    <tr>
                        <td style="padding: 5px; text-align: left; border-bottom: 1px dotted #eee;">${expertName}</td>
                        <td style="padding: 5px; text-align: center; border-bottom: 1px dotted #eee;">${data.avgDeviation.toFixed(4)}</td>
                        <td style="padding: 5px; text-align: center; border-bottom: 1px dotted #eee;">${data.Ck.toFixed(4)}</td>
                        <td style="padding: 5px; text-align: center; font-weight: bold; border-bottom: 1px dotted #eee;">${data.weight.toFixed(4)}</td>
                    </tr>
                `;
            });
            
            stepsHtml += `
                    </tbody>
                </table>
            `;

            stepsHtml += '<p style="font-weight: bold; margin-bottom: 5px; margin-top: 10px;">Матриця Абсолютних Дельт:</p>';
            stepsHtml += `<table style="width: 100%; border-collapse: collapse; font-size: 0.85em; margin-bottom: 10px;">`;
            
            stepsHtml += `<tr style="background-color: #f1f1f1; border-bottom: 1px solid #ddd;"><th>Експерт</th>`;
            defectIds.forEach(dId => {
                 stepsHtml += `<th style="padding: 5px; text-align: center;">${dId} (${avgDefectScores[dId].toFixed(3)})</th>`;
            });
            stepsHtml += `</tr>`;

            activeExpertIds.forEach(eId => {
                const expertName = this.initialExperts[eId] ? `${this.initialExperts[eId].surname} ${this.initialExperts[eId].name}` : '';
                stepsHtml += `<tr><td style="padding: 5px; text-align: left; border-bottom: 1px dotted #eee;">${expertName}</td>`;
                
                defectIds.forEach(dId => {
                    const delta = competenceWeights[eId].absoluteDeviations[dId];
                    stepsHtml += `<td style="padding: 5px; text-align: center; border-bottom: 1px dotted #eee;">${delta.toFixed(3)}</td>`;
                });
                stepsHtml += `</tr>`;
            });
            stepsHtml += `</table>`;
            

            stepsHtml += '<p style="font-weight: bold; margin-bottom: 5px; margin-top: 10px;">Матриця Рангових Оцінок:</p>';
            stepsHtml += `<table style="width: 100%; border-collapse: collapse; font-size: 0.85em; margin-bottom: 10px;">`;
            
            stepsHtml += `<tr style="background-color: #f1f1f1; border-bottom: 1px solid #ddd;"><th style="padding: 5px; text-align: left;">Експерт</th>`;
            defectIds.forEach(dId => {
                 stepsHtml += `<th style="padding: 5px; text-align: center;">${dId}</th>`;
            });
            stepsHtml += `</tr>`;

            activeExpertIds.forEach(eId => {
                const expertName = this.initialExperts[eId] ? `${this.initialExperts[eId].surname} ${this.initialExperts[eId].name}` : '';
                stepsHtml += `<tr><td style="padding: 5px; text-align: left; border-bottom: 1px dotted #eee;">${expertName}</td>`;
                
                defectIds.forEach(dId => {
                    const rank = ranksMatrix[eId][dId];
                    stepsHtml += `<td style="padding: 5px; text-align: center; border-bottom: 1px dotted #eee;">${rank.toFixed(1)}</td>`;
                });

            });

            stepsHtml += `<tr style="background-color: #e0e0e0; font-weight: bold;">
                            <td colspan="1" style="padding: 5px; text-align: left;">Загальна сума:</td>`;
            defectIds.forEach(dId => {
                stepsHtml += `<td style="padding: 5px; text-align: center;">${sumOfRanks[dId].toFixed(1)}</td>`;
            });

            stepsHtml += `</table>`;


            stepsHtml += '<p style="font-weight: bold; margin-bottom: 5px;">Результати Узгодженості:</p>';
            stepsHtml += '<ul>';
            stepsHtml += `<li>Коефіцієнт Конкордації: <strong>${W.toFixed(4)}</strong></li>`;
            
            stepsHtml += `<li>Загальна сума рангів: <strong>${totalRanksSum.toFixed(1)}</strong></li>`;
            stepsHtml += `<li>Середня сума рангів: <strong>${meanRankSumTotal.toFixed(2)}</strong></li>`;
            stepsHtml += `<li>Сума квадратів відхилень: <strong>${S.toFixed(2)}</strong></li>`;
            
            const isConsistentMessage = result.isConsistent ? 
                `<span style="color: green; font-weight: bold;">Узгодженість досягнута</span>` : 
                `<span style="color: red; font-weight: bold;">Неузгодженість</span>`;
                
            stepsHtml += `<li>Статус: ${isConsistentMessage}</li>`;
            
            if (removedExpert) {
                 stepsHtml += `<li style="color: red; font-weight: bold;">Експерта ВИДАЛЕНО: <strong>${removedExpert.name}</strong></li>`;
            }

            stepsHtml += '</ul>';
            
            stepsHtml += '<p style="font-weight: bold; margin-bottom: 5px; margin-top: 10px;">Поточні W:</p>';
            stepsHtml += this.getFinalDefectWeightsHtml(sumOfRanks);

            stepsHtml += '</div>';
        });

        stepsDiv.innerHTML = stepsHtml;
    }

    displayResults(lastResult, isConsistent) {
        const messageDiv = this.finalResultMessage;
        
        if (!lastResult || !lastResult.sumOfRanks) {
            messageDiv.innerHTML = '<p style="color: red; font-weight: bold;">Помилка даних або недостатньо експертів.</p>';
            return;
        }

        const sumOfRanks = lastResult.sumOfRanks; 
        
        let consistencyMessage = '';
        const expertsRemaining = Object.keys(lastResult.competenceWeights).length; 
        
        if (isConsistent && expertsRemaining >= 2) {
            consistencyMessage = `
                <h2>Фінальний Висновок:</h2>
                <p style="color: green; font-weight: bold;">Узгодженість експертів досягнута на ітерації №${lastResult.iteration}!</p>
                <p>Кількість експертів, що залишилася: <strong>${expertsRemaining}</strong></p>
                <p>Коефіцієнт Конкордації: <strong>${lastResult.W.toFixed(4)}</strong></p>
                
                <hr style="margin: 15px 0;">
                
                ${this.getFinalDefectWeightsHtml(sumOfRanks)}
            `;
        } else {
            consistencyMessage = `
                <h2>Фінальний Висновок:</h2>
                <p style="color: red; font-weight: bold;">Узгодженість не досягнута.</p>
                <p>Кількість експертів: <strong>${expertsRemaining}</strong></p>
                <p>Фінальний Коефіцієнт Конкордації: <strong>${lastResult.W.toFixed(4)}</strong></p>
                <p>Рекомендація: Перегляньте дані або залучіть нових експертів.</p>
            `;
        }
        
        messageDiv.innerHTML = consistencyMessage;
    }

    getFinalDefectWeightsHtml(sumOfRanks) {
        const totalSumOfRanks = Object.values(sumOfRanks).reduce((a, b) => a + b, 0);
        
        const defectInfo = Object.keys(sumOfRanks).map(dId => {
            const defectName = this.defects[dId] ? this.defects[dId].name : dId;
            const rankSum = sumOfRanks[dId]; 
            const finalWeight = totalSumOfRanks > 0 ? rankSum / totalSumOfRanks : 0; 
            
            const colorStyle = 'color: black;'; 

            return `<li>
                ${defectName}: 
                <span style="font-size: 0.9em;">(${rankSum.toFixed(1)})</span> 
                <strong style="${colorStyle}">W: ${finalWeight.toFixed(4)}</strong>
            </li>`; 
        }).join('');

        return `
            <ul style="list-style: none; padding-left: 0;">${defectInfo}</ul>
        `;
    }
    
    loadInitialData() {
        this.experts = {};
        this.defects = {};
        this.evaluations = {};
        this.nextExpertId = 1;
        this.nextDefectId = 1;
        this.initialExperts = {}; 

        this.addExpert('Іванов', 'П.', 45); 
        this.addExpert('Петров', 'С.', 52); 
        this.addExpert('Сидорова', 'О.', 38); 
        this.addExpert('Коваль', 'А.', 60); 
        this.addExpert('Лисенко', 'В.', 33); 
        
        this.defects['m1'] = { id: 'm1', name: 'Тріщина в цоколі' };
        this.defects['m2'] = { id: 'm2', name: 'Тріщина в стіні' };
        this.defects['m3'] = { id: 'm3', name: 'Тріщина в плиті' };
        this.defects['m4'] = { id: 'm4', name: 'Тріщина в балці' };
        this.nextDefectId = 5; 
        
        this.evaluations['h1'] = { 'm1': 0.26, 'm2': 0.31, 'm3': 0.11, 'm4': 0.41 };
        this.evaluations['h2'] = { 'm1': 0.31, 'm2': 0.42, 'm3': 0.21, 'm4': 0.12 };
        this.evaluations['h3'] = { 'm1': 0.02, 'm2': 0.09, 'm3': 0.11, 'm4': 0.22 };
        this.evaluations['h4'] = { 'm1': 0.44, 'm2': 0.23, 'm3': 0.34, 'm4': 0.26 };
        this.evaluations['h5'] = { 'm1': 0.18, 'm2': 0.31, 'm3': 0.23, 'm4': 0.05 };

        this.renderTable();
    }
}

const system = new ExpertSystem();

function showExpertModal() { document.getElementById('expert-modal').style.display = 'flex'; }
function showDefectModal() { document.getElementById('defect-modal').style.display = 'flex'; }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }

document.getElementById('expert-form').addEventListener('submit', function(e) {
    e.preventDefault();
    const surname = document.getElementById('expert-surname').value;
    const name = document.getElementById('expert-name').value;
    const age = document.getElementById('expert-age').value;
    system.addExpert(surname, name, age);
    closeModal('expert-modal');
    this.reset();
});

document.getElementById('defect-form').addEventListener('submit', function(e) {
    e.preventDefault();
    const description = document.getElementById('defect-description').value;
    system.addDefect(description);
    closeModal('defect-modal');
    this.reset();
});

