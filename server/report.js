'use strict';
const { score } = require('./scoring');
const { match } = require('./matching');
function validAnswers(answers) {
  return Array.isArray(answers) && answers.length === 20 &&
    answers.every(value => Number.isInteger(value) && value >= 0 && value <= 2);
}
function report(answers) {
  const { dimension_scores, tendencies, strict_tendencies } = score(answers);
  return { ...match(strict_tendencies, answers.join('')), dimension_scores, tendencies };
}
module.exports = { validAnswers, report };
