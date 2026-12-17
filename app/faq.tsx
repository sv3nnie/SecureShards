import React, { useState } from "react";
const faqData = [
  {
    question: "What is SecureShards?",
    answer:
      "SecureShards is a web application that allows users to split and recover secrets using a threshold-based secret sharing scheme. SecureShards uses the Shamir's Secret Sharing algorithm to split a secret into multiple parts called shards, which can be distributed among trusted individuals or stored in secure locations. Shards are end-to-end encrypted using a password provided by the user and can only be reconstructed with the correct password and a sufficient number of shards.",
  },
  {
    question: "How does SecureShards work?",
    answer:
      "Your browser splits the secret using Shamir’s Secret Sharing, then encrypts each shard with your password. Choose how many distinct shards you’ll need. Copies of the same shard in different formats count once.",
  },
  {
    question: "Can I recover older backups?",
    answer:
      "Yes. Legacy TXT files and QR codes still work. They lack authenticated set and threshold information, so check the original recovery instructions and verify the result. To upgrade, recover the secret and create a fresh set. Keep the originals until you test the new backup.",
  },
  {
    question: "How are new shards protected?",
    answer:
      "SecureShards uses AES-256-GCM in your browser. Version 2 uses a random salt and 600,000 rounds of PBKDF2-HMAC-SHA-256 to derive the key and authenticates the set ID, shard number and threshold. Anyone with one file can try password guesses offline. Use Generate for a random 256-bit password and store it separately.",
  },
  {
    question: "What about quantum computers?",
    answer:
      "SecureShards uses symmetric encryption. There is no public-key exchange to migrate to a post-quantum algorithm. AES-256 is expected to remain strong against known quantum attacks, but a short or predictable password can still be guessed.",
  },
  {
    question: "Why would I use SecureShards?",
    answer:
      "SecureShards provides a secure and reliable way to split and recover secrets, ensuring that sensitive information is protected and accessible only to authorized individuals. Examples of use cases for SecureShards include securely storing passwords, encryption keys, recovery phrases, and other confidential data that needs to be safeguarded and shared among trusted parties.",
  },
  {
    question: "Why would I use this instead of a password manager, USB drive or cloud storage?",
    answer:
      "SecureShards offers an additional layer of security by splitting a secret into multiple parts and distributing them among trusted individuals. This reduces the risk of a single point of failure, such as losing access to a password manager, USB drive, or cloud storage account. SecureShards also provides a decentralized approach to secret sharing, allowing users to maintain control over their data and share it securely with others.",
  },
  {
    question: "What is the purpose of shard files?",
    answer:
      "Shard files contain encrypted fragments of the original secret that are generated using the Shamir's Secret Sharing algorithm and end-to-end encrypted with the password provided by the user. Shard files can be distributed among trusted individuals for safekeeping and used to reconstruct the original secret when combined with the correct password and a sufficient number of shards.",
  },
  {
    question: "How do I know if my password is correct?",
    answer:
      "If the recovery process is successful and you receive the correct secret, then your password is correct. If the recovery process fails or returns an incorrect secret, you may need to verify your password and the shards used for recovery.",
  },
  {
    question: "What types of file formats are supported for shards?",
    answer:
      "SecureShards supports text, image, and PDF file formats for shards. Shards can be downloaded as text files (.txt), image files (.png), or PDF files (.pdf) for easy digital or printable storage.",
  },
  {
    question: "Can I share shard files with others?",
    answer:
      "Yes, you can share shard files with trusted individuals for safekeeping. Each shard file contains an encrypted fragment of the original secret and can be used to reconstruct the secret when combined with other shards and the correct password.",
  },
  {
    question: "What happens if I lose a shard file?",
    answer:
      "If you lose a shard file, you may still be able to recover the original secret if you have enough remaining shards, depending on the threshold set during the creation of the shards.",
  },
  {
    question: "What happens if I forget or lose the password?",
    answer:
      "If you forget or lose your password, you will not be able to recover the original secret from the shards. It is important to keep your password secure and accessible only to authorized individuals who may need to reconstruct the secret in the future.",
  },
  {
    question: "Can I change the password for my shards?",
    answer:
      "No, the password used to encrypt the shards cannot be changed. If you need to update the password, you will need to generate new shards with the new password and distribute them accordingly.",
  },
  {
    question: "Where should I store my shard files?",
    answer:
      "Shard files should be stored in multiple secure locations. You can distribute the shard files among trusted individuals, store them in encrypted storage, or keep physical copies in secure locations to ensure that you can access them when needed. Make sure the shard files are not stored in areas that are prone to fire, water damage, or theft.",
  },
];

export default function FAQTab() {
  const [query, setQuery] = useState("");
  const results = faqData.filter(({ question, answer }) =>
    (question + " " + answer).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <dialog id="faq" aria-labelledby="questions">
      <div className="row">
        <h2 id="questions">How it works</h2>
        <form method="dialog">
          <button className="link">Close</button>
        </form>
      </div>
      <p>
        With a 2 of 3 setup, you can lose one shard. Any two different shards and your password bring the
        secret back.
      </p>
      <input
        type="search"
        aria-label="Search questions"
        placeholder="Search questions"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {results.length === 0 && <p>No matching questions found.</p>}
      {results.map(({ question, answer }) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </dialog>
  );
}
