from ragas import evaluate, EvaluationDataset, SingleTurnSample
from ragas.metrics import Faithfulness, LLMContextRecall
from ragas.llms import LangchainLLMWrapper
from azure_rag import chat, answer
from main import documents

cases = [
    ("How many days can I work remotely per week?", "Three days with manager approval."),
    ("When is the first P1 status update due?", "Within 15 minutes."),
    ("When are travel expenses due?", "Within 30 days of travel.")
]
samples = []
for question, reference in cases:
    result = answer(question, "", documents())
    samples.append(SingleTurnSample(user_input=question, response=result["answer"],
                                   retrieved_contexts=[s["text"] for s in result["sources"]],
                                   reference=reference))
print(evaluate(dataset=EvaluationDataset(samples=samples),
               metrics=[Faithfulness(), LLMContextRecall()],
               llm=LangchainLLMWrapper(chat), raise_exceptions=True))
