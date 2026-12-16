document.addEventListener('DOMContentLoaded', () => {
    const adviceID = document.getElementById("adviceID");
    const adviceText = document.getElementById("adviceText");
    const generateBtn = document.getElementById("generateBtn");
    
    async function fetchAdvice() {
        try{
            const result = await fetch('https://api.adviceslip.com/advice', {cache: "no-cache"});
            const data = await result.json();
            adviceID.innerText = `Advice #${data.slip.id}`;
            adviceText.innerText = `"${data.slip.advice}`;
        } catch (error) {
            console.log(error);
        }
    }

    generateBtn.addEventListener("click", fetchAdvice);
    void fetchAdvice()
})