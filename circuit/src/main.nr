// Proves: "I hold the key of one of the addresses in this list", without showing which one.
//
// Private: a signature over a fixed message, the public key it came from, and where that key's address sits in the list.
// Public: the root of the list, the hash of the fixed message, and the card the proof is made for.
use keccak256::keccak256;
use std::hash::poseidon2_permutation;

global DEPTH: u32 = 16; // up to 65,536 wallets in one list

// Two-to-one hash for the tree: a Poseidon2 sponge with two inputs and a fixed tag in the capacity.
fn node(left: Field, right: Field) -> Field {
    poseidon2_permutation([left, right, 0, 0x52454345495054])[0]
}

fn main(
    key_x: [u8; 32],
    key_y: [u8; 32],
    signature: [u8; 64],
    index: Field,
    path: [Field; DEPTH],
    rule: Field,
    root: pub Field,
    message_hi: pub Field,
    message_lo: pub Field,
    card: pub Field,
) {
    // The message is the text the wallet signed. It names the list and the card, so the verifier can rebuild it.
    let hi: [u8; 16] = message_hi.to_be_bytes();
    let lo: [u8; 16] = message_lo.to_be_bytes();
    let mut message = [0; 32];
    for i in 0..16 {
        message[i] = hi[i];
        message[16 + i] = lo[i];
    }
    assert(std::ecdsa_secp256k1::verify_signature(key_x, key_y, signature, message));

    // An address is the last 20 bytes of keccak256(x ‖ y).
    let mut key = [0; 64];
    for i in 0..32 {
        key[i] = key_x[i];
        key[32 + i] = key_y[i];
    }
    let digest = keccak256(key, 64);
    let mut address: Field = 0;
    for i in 12..32 {
        address = address * 256 + digest[i] as Field;
    }

    let bits: [bool; DEPTH] = index.to_le_bits();
    let mut at = address;
    for i in 0..DEPTH {
        at = if bits[i] { node(path[i], at) } else { node(at, path[i]) };
    }
    // The root also commits to the rule the list was built with, so one set of wallets cannot be passed off as the
    // answer to a different question.
    assert(node(at, rule) == root);

    // Ties the proof to one card (or, on chain, to one caller). A proof copied elsewhere does not verify.
    assert(card * card == card * card);
}
